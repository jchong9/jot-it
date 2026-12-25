import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { NoteFile } from '../../src/web/data/noteFile.ts'
import { ConflictError, type SaveState } from '../../src/web/data/saver.ts'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

/** A note on a pretend disk, open in a pretend editor. */
function setup(text: string) {
  const disk = { text, version: 'v0' }
  const kept: string[] = []
  const editor = { text: text as string | null }
  const states: SaveState[] = []
  let count = 0
  const write = (next: string) => Object.assign(disk, { text: next, version: `v${++count}` })
  const readNote = vi.fn(async () => ({ ...disk }))
  const saveNote = vi.fn(async (_c: string, _n: string, next: string, version: string, keepPrevious = false) => {
    if (version !== disk.version) throw new ConflictError({ ...disk })
    if (keepPrevious) kept.push(disk.text)
    return write(next).version
  })
  const onSaved = vi.fn()
  const file = new NoteFile({ readNote, saveNote }, { course: 'CS', note: 'Notes' }, { ...disk }, {
    text: () => editor.text, takeIn: (t) => { editor.text = t }, onState: (s) => states.push(s), onSaved,
  })
  const type = (next: string) => { editor.text = next; file.edit(next) }
  return { disk, kept, editor, states, write, readNote, saveNote, onSaved, file, type }
}

it('saves what you type', async () => {
  const { file, type, disk, states, onSaved } = setup('a\n')
  type('ab\n')
  expect(file.dirty).toBe(true)
  expect(await file.flush()).toBe(true)
  expect(disk.text).toBe('ab\n')
  expect(states.at(-1)).toBe('saved')
  expect(onSaved).toHaveBeenCalledOnce()
})

it('combines edits that do not overlap with changes made elsewhere', async () => {
  const { file, type, write, disk, editor, states } = setup('one\n\ntwo\n\nthree\n')
  write('ONE\n\ntwo\n\nthree\n')
  type('one\n\ntwo\n\nthree!\n')
  expect(await file.flush()).toBe(true)
  expect(disk.text).toBe('ONE\n\ntwo\n\nthree!\n')
  expect(editor.text).toBe(disk.text)
  expect(states).not.toContain('conflict')
})

it('stops at edits that overlap, and changes neither text', async () => {
  const { file, type, write, disk, editor, states } = setup('one\n')
  write('theirs\n')
  type('mine\n')
  expect(await file.flush()).toBe(false)
  expect(states.at(-1)).toBe('conflict')
  expect([disk.text, editor.text]).toEqual(['theirs\n', 'mine\n'])
})

it('keeps your text in a conflict, with theirs among the earlier versions', async () => {
  const { file, type, write, disk, kept } = setup('one\n')
  write('theirs\n')
  type('mine\n')
  await file.flush()
  expect(await file.settle('mine')).toBeNull()
  expect(disk.text).toBe('mine\n')
  expect(kept).toEqual(['theirs\n'])
  expect(file.dirty).toBe(false)
})

it('takes their text in a conflict, with yours among the earlier versions', async () => {
  const { file, type, write, disk, kept } = setup('one\n')
  write('theirs\n')
  type('mine\n')
  await file.flush()
  expect(await file.settle('theirs')).toEqual({ text: 'theirs\n', version: disk.version })
  expect(disk.text).toBe('theirs\n')
  expect(kept).toEqual(['theirs\n', 'mine\n'])
})

it('saves what was typed while a conflict was being settled', async () => {
  const { file, type, write, disk, editor, saveNote } = setup('one\n')
  write('theirs\n')
  type('mine\n')
  await file.flush()
  const save = saveNote.getMockImplementation()!
  saveNote.mockImplementationOnce(async (...args) => { editor.text = 'mine and more\n'; return save(...args) })
  await file.settle('mine')
  await file.flush()
  expect(disk.text).toBe('mine and more\n')
})

it('combines later changes with what was kept, not with the text before the conflict', async () => {
  const { file, type, write, disk } = setup('one\n\nend\n')
  write('theirs\n\nend\n')
  type('mine\n\nend\n')
  await file.flush()
  await file.settle('mine')
  write('one\n\nend\n') // changed elsewhere again, back to how it began
  type('mine\n\nend!\n')
  await file.flush()
  expect(disk.text).toBe('one\n\nend!\n')
})

it('picks up changes from disk only when you have none', async () => {
  const { file, type, write, editor, readNote, disk } = setup('one\n')
  write('two\n')
  await file.pickUp()
  expect(editor.text).toBe('two\n')
  type('two!\n')
  await file.pickUp()
  expect(readNote).toHaveBeenCalledOnce()
  expect(await file.flush()).toBe(true) // the version was picked up too
  expect(disk.text).toBe('two!\n')
})

it('leaves the editor alone if you type while it is reading the disk', async () => {
  const { file, type, write, editor, readNote } = setup('one\n\nend\n')
  write('ONE\n\nend\n')
  const read = readNote.getMockImplementation()!
  readNote.mockImplementationOnce(async () => { const found = await read(); type('one\n\nend!\n'); return found })
  await file.pickUp()
  expect(editor.text).toBe('one\n\nend!\n')
  await file.flush()
  expect(editor.text).toBe('ONE\n\nend!\n')
})

it('never touches the editor once another note has taken its place', async () => {
  const { file, type, write, editor, states, readNote } = setup('one\n\nend\n')
  const read = readNote.getMockImplementation()!
  readNote.mockImplementationOnce(async () => { file.close(); return read() })
  write('ONE\n\nend\n')
  await file.pickUp()
  expect(editor.text).toBe('one\n\nend\n')
  type('one\n\nend!\n')
  const before = states.length
  editor.text = 'another note\n'
  expect(await file.flush()).toBe(false)
  expect(editor.text).toBe('another note\n')
  expect(states).toHaveLength(before)
})
