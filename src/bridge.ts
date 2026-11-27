import snApi from 'sn-extension-api'
import { changedNoteData, readNoteData, withNoteData, type NoteData } from './note-data'

export type Environment = 'web' | 'desktop' | 'mobile'

/** ノートの変更。ノートごとのデータ（折り返しなど）は、それだけが他端末で変わることもあるので、毎回すべて渡す */
export interface NoteUpdate extends NoteData {
  /** エディタに反映すべき本文。本文が変わっていない（ロックの切り替えだけ等）なら undefined */
  text?: string
  locked: boolean
}

export interface NoteBridge {
  /** 最初の NoteUpdate を受け取った後でだけ正しい値になる */
  readonly environment: Environment
  /** preview はノート一覧に表示する文（preview_plain） */
  save(text: string, preview: string): void
  /** ノートごとのデータのうち、渡した値を保存する（undefined を渡した値は消す）。preview は今の本文から作った一覧の文 */
  saveData(values: NoteData, preview: string): void
  /** ノートごとのデータの最新の値（届いたものか、自分が保存したもの） */
  readonly data: NoteData
  /** ノートがロックされているか（最後に届いた通知での状態） */
  readonly locked: boolean
  readPreferences(): Record<string, unknown>
  writePreferences(preferences: Record<string, unknown>): void
}

// SN はノートごとに iframe を作り直す（NoteView が ComponentViewer をノートの uuid ごとに生成する）ので、
// 1 つの iframe の中で扱うノートは 1 つだけ。ノートの切り替えは考えなくてよい。
export function connectNote(onUpdate: (update: NoteUpdate) => void): NoteBridge {
  // ノートの本文とノートごとのデータの最新の値（届いたものか、自分が保存したもの）。本文はノートが届くまで undefined
  let current: string | undefined
  let data: NoteData = {}
  // sn-extension-api の locked は、同期完了の再送（購読者に知らせない）で置き換わった手元のノートを読む。再送の中身は保存した時点のもので、
  // その後にロックしていてもロックなしと読めてしまうので、ロックの変更が必ず届く通知のときの値を持つ
  let locked = false

  // 保存を遅らせると、待っている間に届いた外部変更を古い本文の保存で上書きしてしまう（sn-extension-api は予約した時点のノートを送る）。
  // 0 なら入力のたびにその場で送り、postMessage は順に届くので、古い保存が外部変更を追い越さない
  snApi.initialize({ debounceSave: 0 })
  // 自分の保存は親アプリがエコーせず、同期完了の再送（isMetadataUpdate）は sn-extension-api が捨てるので、
  // ここに届くのは外部からの変更だけ。本文が同じ通知（ロックの切り替え等）でエディタを書き換えるとカーソルが飛ぶので除く。
  // meta はノートの appData[editorIdentifier]（このプラグインのノートごとのデータ）
  snApi.subscribe((text, meta: unknown) => {
    locked = isLocked()
    data = readNoteData(meta)
    if (text === current) {
      onUpdate({ ...data, locked })
    } else {
      current = text
      onUpdate({ text, ...data, locked })
    }
  })

  // sn-extension-api の text / meta の setter は、手元のノート（最後に届いたノート）を丸ごとその場で送る。
  // 手元のノートは同期完了の再送でも置き換わり、その中身は自分の最後の保存より古いことがあるので、本文と meta の片方だけを書くと
  // もう片方が古い値で保存される。送る前に、ずれているほうをすべて最新の値にそろえる（両方ずれていれば 2 回送り、後の送信が正しい）。
  // 手元のノートと同じ値でも、親アプリの値とは違いうる（再送の後に、その古い値へ戻したとき）ので、毎回少なくとも 1 回は送る
  const send = (text: string, preview: string) => {
    // setter がその場で送るので、preview は先に入れる
    snApi.preview = preview
    // ずれている値だけを書き換える。読めない形の値（ほかの版が書いたものなど）は、こちらで変えない限り残す
    const stale = changedNoteData(readNoteData(snApi.meta), data)
    if (stale) snApi.meta = withNoteData(snApi.meta, stale)
    if (!stale || snApi.text !== text) snApi.text = text
  }

  return {
    get environment() {
      return toEnvironment(snApi.environment)
    },
    save(text, preview) {
      current = text
      send(text, preview)
    },
    saveData(values, preview) {
      // 折り返しのボタンはエディタと一緒に作る（最初のノートが届いた後）ので、current が入っていないのは呼び出し側の誤り
      if (current === undefined) throw new Error('ノートが届く前にノートごとのデータを保存しようとしました')
      data = { ...data, ...values }
      send(current, preview)
    },
    get data() {
      return data
    },
    get locked() {
      return locked
    },
    readPreferences() {
      return snApi.extensionMeta ?? {}
    },
    writePreferences(preferences) {
      snApi.extensionMeta = preferences
    },
  }
}

function isLocked(): boolean {
  try {
    return snApi.locked === true
  } catch (error) {
    // appData に org.standardnotes.sn ドメインがないノートでは sn-extension-api の getter が TypeError を投げる。
    // ドメインがない＝ロックが一度も設定されていないので false とみなす
    if (error instanceof TypeError) return false
    throw error
  }
}

function toEnvironment(value: string | undefined): Environment {
  return value === 'desktop' || value === 'mobile' ? value : 'web'
}
