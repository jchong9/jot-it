import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { decode, encode } from '../../src/core/sync/files.ts'
import { browserDisk } from '../../src/store/browserDisk.ts'
import type { Disk } from '../../src/store/disk.ts'
import { NoteStore, StoreError } from '../../src/store/store.ts'

// The same expectations as the computer's storage in server.test.ts.
let disk: Disk
let store: NoteStore
let now: number
let count = 0
beforeEach(() => {
  disk = browserDisk(`test-${count++}`)
  now = Date.parse('2026-12-23T10:00:00Z')
  store = new NoteStore(disk, 'notes', () => now)
})

const history = (note = 'Notes') => disk.list(`notes/BIO 201/.history/${note}`).catch(() => [])

describe('NoteStore on a phone', () => {
  it('creates a course with a first note, as plain files', async () => {
    await store.createCourse('BIO 201')
    expect(decode(await disk.read('notes/BIO 201/Notes.md'))).toBe('')
    expect((await store.listCourses())[0]).toMatchObject({ name: 'BIO 201', notes: [{ name: 'Notes' }] })
  })

  it('saves text that a new store can read back, leaving no temporary files', async () => {
    await store.createCourse('BIO 201')
    const { version } = await store.readNote('BIO 201', 'Notes')
    await store.saveNote('BIO 201', 'Notes', '# Lecture 1: Cells\n', version)
    expect((await new NoteStore(disk, 'notes').readNote('BIO 201', 'Notes')).text).toBe('# Lecture 1: Cells\n')
    expect((await disk.list('notes/BIO 201')).map((e) => e.name)).toEqual(['Notes.md'])
  })

  it('refuses to overwrite a change made outside the app', async () => {
    await store.createCourse('BIO 201')
    const { version } = await store.readNote('BIO 201', 'Notes')
    await disk.write('notes/BIO 201/Notes.md', encode('outside'))
    await expect(store.saveNote('BIO 201', 'Notes', 'mine', version)).rejects.toMatchObject({ code: 'conflict' })
    expect((await store.readNote('BIO 201', 'Notes')).text).toBe('outside')
  })

  it('lets only one of two simultaneous saves win', async () => {
    await store.createCourse('BIO 201')
    const { version } = await store.readNote('BIO 201', 'Notes')
    const results = await Promise.allSettled(
      ['a', 'b'].map((t) => store.saveNote('BIO 201', 'Notes', t, version)),
    )
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected'])
  })

  it('keeps an earlier version every few minutes, and always when asked', async () => {
    await store.createCourse('BIO 201')
    let { version } = await store.readNote('BIO 201', 'Notes')
    const save = async (text: string, keep = false) => {
      now += 1000
      ;({ version } = await store.saveNote('BIO 201', 'Notes', text, version, keep))
    }
    await save('one')
    expect(await history()).toHaveLength(0) // nothing worth keeping before it
    await save('two')
    await save('three')
    expect(await history()).toHaveLength(1)
    await save('four', true)
    expect(await history()).toHaveLength(2)
    now += 6 * 60_000
    await save('five')
    expect(await history()).toHaveLength(3)
  })

  it('never recreates a note that was deleted', async () => {
    await store.createCourse('BIO 201')
    const { version } = await store.readNote('BIO 201', 'Notes')
    await store.deleteNote('BIO 201', 'Notes')
    await expect(store.saveNote('BIO 201', 'Notes', 'x', version)).rejects.toMatchObject({ code: 'missing' })
  })

  it('renames a note with its earlier versions, and will not replace another', async () => {
    await store.createCourse('BIO 201')
    let { version } = await store.readNote('BIO 201', 'Notes')
    ;({ version } = await store.saveNote('BIO 201', 'Notes', 'one', version))
    await store.saveNote('BIO 201', 'Notes', 'two', version)
    await store.renameNote('BIO 201', 'Notes', 'Term 1')
    expect((await store.readNote('BIO 201', 'Term 1')).text).toBe('two')
    expect(await history('Term 1')).toHaveLength(1)
    await store.createNote('BIO 201', 'Other')
    await expect(store.renameNote('BIO 201', 'Other', 'Term 1')).rejects.toMatchObject({ code: 'exists' })
    await store.renameNote('BIO 201', 'Term 1', 'term 1') // capitals only
    expect((await store.listCourses())[0]!.notes.map((n) => n.name)).toEqual(['Other', 'term 1'])
  })

  it('puts back what was just deleted, unless the name is taken', async () => {
    await store.createCourse('BIO 201')
    const { version } = await store.readNote('BIO 201', 'Notes')
    await store.saveNote('BIO 201', 'Notes', 'cells', version)
    await store.restore(await store.deleteNote('BIO 201', 'Notes'), 'BIO 201', 'Notes')
    expect((await store.readNote('BIO 201', 'Notes')).text).toBe('cells')
    const item = await store.deleteCourse('BIO 201')
    await store.createCourse('BIO 201')
    await expect(store.restore(item, 'BIO 201', null)).rejects.toMatchObject({ code: 'exists' })
    await store.deleteCourse('BIO 201')
    await store.restore(item, 'BIO 201', null)
    expect((await store.readNote('BIO 201', 'Notes')).text).toBe('cells')
    await expect(store.restore('../BIO 201', 'Other', null)).rejects.toMatchObject({ code: 'invalid' })
  })

  it('moves deleted things to a trash folder', async () => {
    await store.createCourse('BIO 201')
    await store.deleteCourse('BIO 201')
    expect(await store.listCourses()).toEqual([])
    expect(await disk.list('notes/.trash')).toHaveLength(1)
  })

  it.each(['../evil', 'a/b', 'a\\b', '.hidden', '', '  ', 'x'.repeat(101), 'a\0b', 'a:b'])(
    'rejects the name %j',
    async (name) => {
      await expect(store.createCourse(name)).rejects.toBeInstanceOf(StoreError)
      await expect(store.readNote(name, 'Notes')).rejects.toBeInstanceOf(StoreError)
    },
  )

  it('rejects a duplicate course', async () => {
    await store.createCourse('BIO 201')
    await expect(store.createCourse('BIO 201')).rejects.toMatchObject({ code: 'exists' })
  })
})
