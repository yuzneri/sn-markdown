// @vitest-environment jsdom
// エディタ（createEditor の setWrap）で、長い行を折り返すかを切り替えられることを確かめる
import { afterEach, describe, expect, it } from 'vitest'
import { EditorView } from '@codemirror/view'
import { createEditor } from './editor'
import './jsdom-range'

const parents: HTMLElement[] = []
afterEach(() => parents.splice(0).forEach((parent) => parent.remove()))

function create(doc: string) {
  const parent = document.body.appendChild(document.createElement('div'))
  parents.push(parent)
  const editor = createEditor(parent, { text: doc, locked: false }, { onChange: () => {}, onError: () => {}, onContextChange: () => {}, onFoldsChange: () => {} })
  const view = EditorView.findFromDOM(parent)!
  return { editor, view }
}

describe('setWrap', () => {
  it('既定では折り返し、切り替えられる', () => {
    const { editor, view } = create('# a')
    const wrapping = () => view.contentDOM.classList.contains('cm-lineWrapping')
    expect(wrapping()).toBe(true)
    editor.setWrap(false)
    expect(wrapping()).toBe(false)
    editor.setWrap(true)
    expect(wrapping()).toBe(true)
  })
})
