import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_MARKUP } from '../../src/core/parse/markup.ts'
import { createApp } from '../../src/server/app.ts'
import { nodeDisk } from '../../src/server/nodeDisk.ts'
import { NoteStore, StoreError } from '../../src/store/store.ts'

let dir: string
let store: NoteStore
let now: number
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'notes-'))
  now = Date.parse('2026-12-23T10:00:00Z')
  store = new NoteStore(nodeDisk, dir, () => now)
})
afterEach(() => rm(dir, { recursive: true, force: true }))

const history = (note = 'Notes') => readdir(join(dir, 'BIO 201', '.history', note)).catch(() => [])

describe('NoteStore', () => {
  it('creates a course with a first note, as plain files', async () => {
    await store.createCourse('BIO 201')
    expect(await readFile(join(dir, 'BIO 201', 'Notes.md'), 'utf8')).toBe('')
    expect((await store.listCourses())[0]).toMatchObject({ name: 'BIO 201', notes: [{ name: 'Notes' }] })
  })

  it('saves text that a new store can read back, leaving no temporary files', async () => {
    await store.createCourse('BIO 201')
    const { version } = await store.readNote('BIO 201', 'Notes')
    await store.saveNote('BIO 201', 'Notes', '# Lecture 1: Cells\n', version)
    expect((await new NoteStore(nodeDisk, dir).readNote('BIO 201', 'Notes')).text).toBe('# Lecture 1: Cells\n')
    expect(await readdir(join(dir, 'BIO 201'))).toEqual(['Notes.md'])
  })

  it('refuses to overwrite a change made outside the app', async () => {
    await store.createCourse('BIO 201')
    const { version } = await store.readNote('BIO 201', 'Notes')
    await writeFile(join(dir, 'BIO 201', 'Notes.md'), 'outside')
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
    expect(await readdir(join(dir, '.trash'))).toHaveLength(1)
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

describe('api', () => {
  const call = (path: string, method = 'GET', body?: unknown, headers = {}) =>
    createApp(store).request(`http://localhost:4321/api${path}`, {
      method,
      headers: { host: 'localhost:4321', 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    })

  it('creates, saves and reports conflicts with the current text', async () => {
    expect((await call('/courses', 'POST', { name: 'BIO 201' })).status).toBe(201)
    const path = '/courses/BIO%20201/notes/Notes'
    const { version } = await (await call(path)).json()
    expect((await call(path, 'PUT', { text: 'hi', version })).status).toBe(200)
    const stale = await call(path, 'PUT', { text: 'late', version })
    expect(stale.status).toBe(409)
    expect(await stale.json()).toMatchObject({ code: 'conflict', current: { text: 'hi' } })
  })
  it('explains bad input', async () => {
    expect((await call('/courses', 'POST', { name: 5 })).status).toBe(400)
    expect((await call('/courses/None/notes/Notes')).status).toBe(404)
  })
  it('saves markup settings, rejects bad ones, and reports a damaged file', async () => {
    expect(await (await call('/markup')).json()).toEqual(DEFAULT_MARKUP)
    const changed = { ...DEFAULT_MARKUP, key: '!!', ignoreCase: true }
    expect((await call('/markup', 'PUT', changed)).status).toBe(200)
    expect(await new NoteStore(nodeDisk, dir).readMarkup()).toEqual(changed)
    expect((await call('/markup', 'PUT', { ...changed, key: '' })).status).toBe(400)
    expect(await store.readMarkup()).toEqual(changed)
    expect(await store.listCourses()).toEqual([])
    await writeFile(join(dir, 'markup.json'), '{oops')
    expect((await call('/markup')).status).toBe(400)
  })
  it('stores images and refuses other files', async () => {
    await store.createCourse('BIO 201')
    const app = createApp(store)
    const put = (path: string, headers = {}) => app.request(`http://localhost:4321/api/file?path=${encodeURIComponent(path)}`, {
      method: 'PUT', body: new Uint8Array([1, 2, 3]), headers: { host: 'localhost:4321', 'content-type': 'application/octet-stream', ...headers },
    })
    expect((await put('BIO 201/images/a.png')).status).toBe(200)
    expect((await put('BIO 201/images/a.png')).status).toBe(409) // never replaced by accident
    expect((await put('../evil.md')).status).toBe(400)
    expect((await put('BIO 201/images/a.svg')).status).toBe(400)
    expect((await put('BIO 201/images/b.png', { origin: 'http://evil.com' })).status).toBe(403)
    const image = await call('/file?path=BIO%20201%2Fimages%2Fa.png')
    expect(image.headers.get('content-type')).toBe('image/png')
    expect([...new Uint8Array(await image.arrayBuffer())]).toEqual([1, 2, 3])
  })
  it('refuses other websites', async () => {
    expect((await call('/courses', 'GET', undefined, { host: 'evil.com' })).status).toBe(403)
    expect((await call('/courses', 'POST', { name: 'x' }, { origin: 'http://evil.com' })).status).toBe(403)
    expect((await call('/courses', 'POST', { name: 'x' }, { 'content-type': 'text/plain' })).status).toBe(415)
  })
})
