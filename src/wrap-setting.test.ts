// 表示する折り返しの決め方（createWrapSetting）を確かめる
import { describe, expect, it } from 'vitest'
import { createWrapSetting } from './wrap-setting'

describe('折り返し', () => {
  it('保存した値を使い、未設定なら折り返す', () => {
    const setting = createWrapSetting()
    expect(setting.wrap(false, false)).toBe(false)
    expect(setting.wrap(undefined, false)).toBe(true)
  })

  it('ロック中に切り替えた値は、ロック中だけ使う', () => {
    const setting = createWrapSetting()
    setting.wrapWhileLocked(false)
    expect(setting.wrap(true, true)).toBe(false)
  })

  it('ロック中に切り替えていなければ、ロック中も保存した値を使う', () => {
    const setting = createWrapSetting()
    expect(setting.wrap(false, true)).toBe(false)
  })

  it('ロックが外れたら、ロック中に切り替えた値を捨て、保存した値に戻る（次にロックしたときも残らない）', () => {
    const setting = createWrapSetting()
    setting.wrapWhileLocked(false)
    setting.unlocked()
    expect(setting.wrap(true, false)).toBe(true)
    expect(setting.wrap(true, true)).toBe(true)
  })
})
