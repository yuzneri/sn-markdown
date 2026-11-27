import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NoteUpdate } from './bridge'

interface FakeNote {
  text: string
  meta: unknown
  preview: string
}

// sn-extension-api の代役。本物と同じく、最後に届いたノートを 1 つ持ち、text / meta の setter はそのノートを丸ごとその場で送る
const fake = vi.hoisted(() => ({
  listener: undefined as ((text: string, meta: unknown) => void) | undefined,
  locked: (): boolean => false,
  environment: undefined as string | undefined,
  initializeOptions: undefined as unknown,
  note: { text: '', meta: undefined, preview: '' } as FakeNote,
  /** 書いた順（preview・meta・text） */
  writes: [] as string[],
  sent: [] as FakeNote[],
  send() {
    fake.sent.push(structuredClone(fake.note))
  },
}))

vi.mock('sn-extension-api', () => ({
  default: {
    initialize: (options: unknown) => {
      fake.initializeOptions = options
    },
    subscribe: (listener: (text: string, meta: unknown) => void) => {
      fake.listener = listener
    },
    get locked() {
      return fake.locked()
    },
    get text() {
      return fake.note.text
    },
    set text(value: string) {
      fake.writes.push('text')
      fake.note.text = value
      fake.send()
    },
    set preview(value: string) {
      fake.writes.push('preview')
      fake.note.preview = value
    },
    get meta() {
      return fake.note.meta
    },
    set meta(value: unknown) {
      fake.writes.push('meta')
      fake.note.meta = value
      fake.send()
    },
    get environment() {
      return fake.environment
    },
  },
}))

const { connectNote } = await import('./bridge')

function connect() {
  const updates: NoteUpdate[] = []
  const bridge = connectNote((update) => updates.push(update))
  /** 親アプリからのふつうの通知（外部の変更・ロックの切り替えなど） */
  const receive = (text: string, meta?: unknown) => {
    fake.note = { text, meta: structuredClone(meta), preview: fake.note.preview }
    fake.listener?.(text, structuredClone(meta))
  }
  /** 同期完了の再送（isMetadataUpdate）。sn-extension-api は手元のノートを置き換えるが、購読者には知らせない */
  const echo = (text: string, meta?: unknown) => {
    fake.note = { text, meta: structuredClone(meta), preview: fake.note.preview }
  }
  const lastSent = () => fake.sent.at(-1)
  return { bridge, updates, receive, echo, lastSent }
}

describe('connectNote', () => {
  beforeEach(() => {
    fake.locked = () => false
    fake.environment = undefined
    fake.note = { text: '', meta: undefined, preview: '' }
    fake.writes = []
    fake.sent = []
  })

  it('最初に届いた本文をエディタに渡す', () => {
    const { updates, receive } = connect()
    receive('# a')
    expect(updates).toEqual([{ text: '# a', locked: false }])
  })

  it('本文が変わらない通知（ロックの切り替え等）では本文を渡さない', () => {
    const { updates, receive } = connect()
    receive('# a')
    fake.locked = () => true
    receive('# a')
    expect(updates.at(-1)).toEqual({ locked: true })
  })

  it('自分が保存した本文と同じ通知では本文を渡さず、外部の変更は渡す', () => {
    const { bridge, updates, receive } = connect()
    receive('# a')
    bridge.save('# ab', 'ab')
    expect(fake.note.text).toBe('# ab')
    receive('# ab')
    expect(updates.at(-1)).toEqual({ locked: false })
    receive('# changed elsewhere')
    expect(updates.at(-1)).toEqual({ text: '# changed elsewhere', locked: false })
  })

  it('ノートごとのデータ（折り返し）を渡し、それだけが変わった通知でも渡す', () => {
    const { updates, receive } = connect()
    receive('# a', { wrap: false })
    expect(updates.at(-1)).toEqual({ text: '# a', wrap: false, locked: false })
    receive('# a', { wrap: true })
    expect(updates.at(-1)).toEqual({ wrap: true, locked: false })
  })

  it('appData にロックのドメインがない（getter が TypeError を投げる）ノートはロックなしとみなす', () => {
    fake.locked = () => {
      throw new TypeError("Cannot read properties of undefined (reading 'locked')")
    }
    const { updates, receive } = connect()
    receive('# a')
    expect(updates).toEqual([{ text: '# a', locked: false }])
  })

  it('TypeError 以外の例外は握りつぶさない', () => {
    fake.locked = () => {
      throw new Error('unexpected')
    }
    const { receive } = connect()
    expect(() => receive('# a')).toThrow('unexpected')
  })

  it('今のロックの状態は、最後に届いた通知での状態', () => {
    const { bridge, receive } = connect()
    receive('# a')
    expect(bridge.locked).toBe(false)
    fake.locked = () => true
    receive('# a')
    expect(bridge.locked).toBe(true)
  })

  it('同期完了の再送で手元のノートがロックなしに戻っても、ロック中とみなす', () => {
    const { bridge, receive, echo } = connect()
    fake.locked = () => true
    receive('# a')
    fake.locked = () => false
    echo('# a')
    expect(bridge.locked).toBe(true)
  })

  it('保存を遅らせない（待っている間に届いた外部変更を、古い本文の保存で上書きしないため）', () => {
    connect()
    expect(fake.initializeOptions).toEqual({ debounceSave: 0 })
  })

  it('環境は desktop と mobile 以外を web とみなす', () => {
    const { bridge } = connect()
    fake.environment = 'mobile'
    expect(bridge.environment).toBe('mobile')
    fake.environment = undefined
    expect(bridge.environment).toBe('web')
  })

  describe('保存', () => {
    it('一覧用のプレビュー文は本文より先に入れる（本文の setter がその場で保存を送るため）', () => {
      const { bridge, receive } = connect()
      receive('# a')
      fake.writes = []
      bridge.save('# ab', 'ab')
      expect(fake.writes).toEqual(['preview', 'text'])
    })

    it('ノートごとのデータの保存は、ほかの値を残して書き換え、本文は変えず、一覧の文を入れる', () => {
      const { bridge, receive, lastSent } = connect()
      receive('# a', { other: 1 })
      bridge.saveData({ wrap: false }, 'a')
      expect(lastSent()).toEqual({ text: '# a', meta: { wrap: false, other: 1 }, preview: 'a' })
      expect(bridge.data).toEqual({ wrap: false })
    })

    it('再送で手元のノートが古い折り返しに戻っていても、本文の保存は最新の折り返しを送る', () => {
      const { bridge, receive, echo, lastSent } = connect()
      receive('# a', { wrap: true })
      bridge.saveData({ wrap: false }, 'a')
      echo('# a', { wrap: true })
      bridge.save('# ab', 'ab')
      expect(lastSent()).toMatchObject({ text: '# ab', meta: { wrap: false } })
    })

    it('再送で手元のノートが古い本文に戻っていても、折り返しの保存は最新の本文を送る', () => {
      const { bridge, receive, echo, lastSent } = connect()
      receive('# a')
      bridge.save('# ab', 'ab')
      echo('# a')
      bridge.saveData({ wrap: false }, 'ab')
      expect(lastSent()).toMatchObject({ text: '# ab', meta: { wrap: false } })
    })

    it('ずれていなければ、1 回の保存で 1 回だけ送る', () => {
      const { bridge, receive } = connect()
      receive('# a', { wrap: true })
      bridge.save('# ab', 'ab')
      bridge.saveData({ wrap: false }, 'ab')
      expect(fake.sent).toHaveLength(2)
    })

    it('読めない形の値（ほかの版が書いたものなど）は、本文の保存で書き換えない', () => {
      const { bridge, receive, lastSent } = connect()
      receive('# a', { wrap: 'yes' })
      bridge.save('# ab', 'ab')
      expect(lastSent()?.meta).toEqual({ wrap: 'yes' })
    })
  })
})
