import { describe, expect, it } from 'vitest'
import { changedNoteData, readNoteData, withNoteData } from './note-data'

describe('readNoteData', () => {
  it('ノートごとのデータから、このプラグインの値を読む', () => {
    expect(readNoteData({ wrap: false, other: 1 })).toEqual({ wrap: false })
  })

  it.each([[undefined], [null], ['x'], [{}], [{ wrap: 'false' }]])('形が違う値は読まない（%j）', (data) => {
    expect(readNoteData(data)).toEqual({})
  })
})

describe('withNoteData', () => {
  it('渡した値を書き換え、ほかの値は残す。元のデータは変えない', () => {
    const data = { wrap: true, other: 1 }
    expect(withNoteData(data, { wrap: false })).toEqual({ wrap: false, other: 1 })
    expect(data).toEqual({ wrap: true, other: 1 })
  })

  it('undefined を渡した値は消す。データがまだないノートでも書ける', () => {
    expect(withNoteData({ wrap: true, other: 1 }, { wrap: undefined })).toEqual({ other: 1 })
    expect(withNoteData(undefined, { wrap: false })).toEqual({ wrap: false })
  })
})

describe('changedNoteData', () => {
  it('値が違うものだけを返し、違いがなければ undefined', () => {
    expect(changedNoteData({ wrap: true }, { wrap: false })).toEqual({ wrap: false })
    expect(changedNoteData({ wrap: true }, {})).toHaveProperty('wrap', undefined)
    expect(changedNoteData({ wrap: true }, { wrap: true })).toBeUndefined()
  })
})
