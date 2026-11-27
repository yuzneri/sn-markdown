/** ノートごとのデータ（appData[editorIdentifier]）に置く、このプラグインの値。どれも、ないときは未設定 */
export interface NoteData {
  /** 長い行を折り返すか。未設定なら折り返す */
  wrap?: boolean
}

type NoteDataKey = keyof NoteData

// 値ごとの読み方。形が違う値（ほかの版が書いたものなど）は undefined（未設定）とみなす
const readers: { [K in NoteDataKey]-?: (value: unknown) => NoteData[K] } = {
  wrap: readBoolean,
}

const noteDataKeys = Object.keys(readers) as NoteDataKey[]

/** ノートごとのデータから、このプラグインの値を読む */
export function readNoteData(data: unknown): NoteData {
  const record = asRecord(data)
  const values: Record<string, unknown> = {}
  for (const key of noteDataKeys) {
    const value = readers[key](record[key])
    if (value !== undefined) values[key] = value
  }
  return values as NoteData
}

/** changes にある名前の値を書き換えたノートごとのデータ。値が undefined の名前は消す。ほかの値は残し、元のデータは変えない */
export function withNoteData(data: unknown, changes: NoteData): Record<string, unknown> {
  const result = { ...asRecord(data) }
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) delete result[key]
    else result[key] = value
  }
  return result
}

/** next のうち、current と値が違うものだけ（消えた値は undefined として含める）。違いがなければ undefined */
export function changedNoteData(current: NoteData, next: NoteData): NoteData | undefined {
  const changed = noteDataKeys.filter((key) => current[key] !== next[key])
  return changed.length === 0 ? undefined : (Object.fromEntries(changed.map((key) => [key, next[key]])) as NoteData)
}

function readBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function asRecord(data: unknown): Record<string, unknown> {
  return typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {}
}
