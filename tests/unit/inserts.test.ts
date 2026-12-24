import { EditorState } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { describe, expect, test } from 'vitest'
import { DEFAULT_MARKUP } from '../../src/core/parse/markup.ts'
import { INSERTS } from '../../src/web/inserts/index.ts'

/** Runs an insert on a one-line note, without a browser. */
function insertInto(text: string, name: string, markup = DEFAULT_MARKUP) {
  let state = EditorState.create({ doc: text, selection: { anchor: text.length } })
  const view = { get state() { return state }, dispatch: (change: object) => { state = state.update(change).state }, focus() {} } as unknown as EditorView
  const insert = INSERTS.find((i) => i.name === name)!
  if (insert.accept !== undefined) throw new Error('Needs a file')
  insert.run({ view, markup, editTable() {}, addImages() {} })
  return { text: state.doc.toString(), selected: state.sliceDoc(state.selection.main.from, state.selection.main.to) }
}

describe('the Insert menu', () => {
  test('lists each thing once', () => {
    expect(new Set(INSERTS.map((i) => i.name)).size).toBe(INSERTS.length)
  })
  test.each([['Code', 'python'], ['Formula', 'T(n) = 2T(n/2) + O(n)'], ['Algorithm', 'Algorithm name'], ['Tree or graph', '8 --> 3'], ['State machine', 'q0 --> q1: a']])(
    '%s goes below the line, ready to be typed over', (name, selected) => {
      const after = insertInto('A thought', name)
      expect(after.text).toMatch(/^A thought\n\n\S/)
      expect(after.selected).toBe(selected)
    })
  test('uses your own markers', () => {
    const { text } = insertInto('', 'Algorithm', { ...DEFAULT_MARKUP, definition: '=>', unfinished: ['FIXME'] })
    expect(text).toContain('Algorithm name => what it does')
    expect(text).toContain('- Time: FIXME')
  })
})
