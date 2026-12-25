import 'fake-indexeddb/auto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { encode, fingerprint } from '../../src/core/sync/files.ts'
import { createApp } from '../../src/server/app.ts'
import { nodeDisk } from '../../src/server/nodeDisk.ts'
import { browserDisk } from '../../src/store/browserDisk.ts'
import type { Disk } from '../../src/store/disk.ts'
import { NoteStore } from '../../src/store/store.ts'

let count = 0
describe.each(['computer', 'phone'])('deleted notes on a %s', (kind) => {
  let disk: Disk
  let root: string
  let store: NoteStore
  let now: number
  beforeEach(async () => {
    root = kind === 'phone' ? 'notes' : await mkdtemp(join(tmpdir(), 'trash-'))
    disk = kind === 'phone' ? browserDisk(`trash-${count++}`) : nodeDisk
    now = Date.parse('2026-12-24T10:00:00Z')
    store = new NoteStore(disk, root, () => now)
  })
  afterEach(async () => { if (kind === 'computer') await rm(root, { recursive: true }) })

  const names = async (folder: string) => (await disk.list(`${root}/${folder}`).catch(() => [])).map((e) => e.name)
  async function write(course: string, note: string, text: string) {
    await store.createCourse(course).catch(() => {})
    await store.createNote(course, note).catch(() => {})
    await store.saveNote(course, note, text, (await store.readNote(course, note)).version)
  }

  it('lists what was deleted, newest first, with something to recognize it by', async () => {
    expect(await store.listTrash()).toEqual({ deleted: [], others: [] })
    await write('CS', 'Notes', '# Lecture 1: Trees\n\n# Lecture 2: Heaps\n')
    await write('CS', 'Ideas', '\n  a plain line\nmore\n')
    await store.deleteNote('CS', 'Notes')
    now += 1000
    await store.deleteNote('CS', 'Ideas')
    now += 1000
    await write('BIO', 'Week 2', 'x')
    await store.deleteCourse('BIO')
    expect((await store.listTrash()).deleted).toMatchObject([
      { course: 'BIO', note: null, about: 'Notes, Week 2', at: now },
      { course: 'CS', note: 'Ideas', about: 'a plain line' },
      { course: 'CS', note: 'Notes', about: 'Trees, Heaps' },
    ])
  })

  it('restores under a new name when the old one is taken', async () => {
    await write('CS', 'Notes', 'old')
    const note = await store.deleteNote('CS', 'Notes')
    await write('CS', 'Notes', 'new')
    expect(await store.restore(note)).toEqual({ course: 'CS', note: 'Notes (restored)' })
    expect((await store.readNote('CS', 'Notes')).text).toBe('new')
    expect((await store.readNote('CS', 'Notes (restored)')).text).toBe('old')

    const course = await store.deleteCourse('CS')
    await write('CS', 'Notes', 'third')
    expect(await store.restore(course)).toEqual({ course: 'CS (restored)', note: null })
    expect((await store.readNote('CS', 'Notes')).text).toBe('third')
    expect(await names('.trash')).toEqual([])
  })

  it('brings back the course a note was in, whatever its name', async () => {
    await write('CS 240 - Data - B', 'Week 1 - Trees', 'x')
    const item = await store.deleteNote('CS 240 - Data - B', 'Week 1 - Trees')
    await store.deleteCourse('CS 240 - Data - B')
    expect(await store.restore(item)).toEqual({ course: 'CS 240 - Data - B', note: 'Week 1 - Trees' })
  })

  it('understands notes deleted before names were kept apart', async () => {
    await write('CS - 240', 'Notes', 'x')
    const old = '2026-12-01T10-00-00.000Z ab12 CS - 240 - Trees.md'
    await store.deleteNote('CS - 240', 'Notes')
    await disk.write(`${root}/.trash/${old}`, encode('trees'))
    expect((await store.listTrash()).deleted).toContainEqual(expect.objectContaining({ course: 'CS - 240', note: 'Trees' }))
    expect(await store.restore(old)).toEqual({ course: 'CS - 240', note: 'Trees' })
  })

  it('deletes only what it is asked to, with its earlier versions', async () => {
    await write('CS', 'Notes', 'one')
    now += 3_600_000
    await write('CS', 'Notes', 'two')
    await write('CS', 'Other', 'keep')
    now += 3_600_000
    await write('CS', 'Other', 'keep this')
    expect(await names('CS/.history')).toEqual(expect.arrayContaining(['Notes', 'Other']))
    const notes = await store.deleteNote('CS', 'Notes')
    const other = await store.deleteNote('CS', 'Other')
    await store.deleteForever([notes, '../CS', '..', '', '.', 'CS'])
    expect(await names('.trash')).toEqual([other])
    expect(await names('CS/.history')).toEqual(['Other'])
    await store.restore(other)
    expect((await store.readNote('CS', 'Other')).text).toBe('keep this')
    await expect(store.restore(notes)).rejects.toMatchObject({ code: 'missing' })
  })

  it('keeps earlier versions that a note of the same name still uses', async () => {
    await write('CS', 'Notes', 'one')
    now += 3_600_000
    await write('CS', 'Notes', 'two')
    const item = await store.deleteNote('CS', 'Notes')
    await write('CS', 'Notes', 'again')
    await store.deleteForever([item])
    expect(await names('CS/.history')).toEqual(['Notes'])
    expect((await store.readNote('CS', 'Notes')).text).toBe('again')
  })

  it('deletes a whole course for good', async () => {
    await write('CS', 'Notes', 'x')
    await write('CS 2', 'Notes', 'y')
    await store.writeFile('CS/images/a.png', encode('picture'), null)
    await store.deleteForever([await store.deleteCourse('CS')])
    expect(await names('.trash')).toEqual([])
    expect((await store.listCourses()).map((c) => c.name)).toEqual(['CS 2'])
  })

  it('restores a note with its pictures after syncing deleted the course file by file', async () => {
    await write('CS', 'Notes', '![a tree](images/a.png)')
    await store.writeFile('CS/images/a.png', encode('picture'), null)
    for (const [path, print] of Object.entries(await store.files())) await store.removeFile(path, print)
    const { deleted, others } = await store.listTrash()
    expect(deleted).toMatchObject([{ course: 'CS', note: 'Notes' }])
    expect(others.length).toBeGreaterThan(0)
    await store.restore(deleted[0]!.item)
    expect(await fingerprint(await store.readFile('CS/images/a.png'))).toBe(await fingerprint(encode('picture')))
  })

  it('is reached through the api', async () => {
    const call = (path: string, method = 'GET', body?: unknown) => createApp(store).request(`http://localhost:4321/api${path}`, {
      method, headers: { host: 'localhost:4321', 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
    })
    await write('CS', 'Notes', 'x')
    const item = await store.deleteNote('CS', 'Notes')
    expect((await (await call('/trash')).json()).deleted).toMatchObject([{ item }])
    expect((await call('/trash', 'DELETE', { items: 'all' })).status).toBe(400)
    expect(await (await call('/restore', 'POST', { item })).json()).toEqual({ course: 'CS', note: 'Notes' })
    expect((await call('/trash', 'DELETE', { items: [await store.deleteNote('CS', 'Notes')] })).status).toBe(200)
    expect(await store.listTrash()).toEqual({ deleted: [], others: [] })
  })
})
