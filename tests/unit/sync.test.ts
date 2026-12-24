import 'fake-indexeddb/auto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { encode, fingerprint, isNotesFile } from '../../src/core/sync/files.ts'
import { mergeNotes } from '../../src/core/sync/merge.ts'
import { sync } from '../../src/core/sync/sync.ts'
import { nodeDisk } from '../../src/server/nodeDisk.ts'
import { browserDisk } from '../../src/store/browserDisk.ts'
import { NoteStore } from '../../src/store/store.ts'
import { connectGitHub, gitHubFiles } from '../../src/web/data/github.ts'
import { FakeGitHub } from '../fakeGitHub.ts'

describe('mergeNotes', () => {
  const base = 'one\ntwo\nthree\nfour\nfive'
  it('combines edits in different places', () => {
    expect(mergeNotes(base, 'ONE\ntwo\nthree\nfour\nfive', 'one\ntwo\nthree\nfour\nFIVE')).toEqual({ text: 'ONE\ntwo\nthree\nfour\nFIVE', clean: true })
  })
  it('keeps what both devices added at the end', () => {
    expect(mergeNotes('a\n', 'a\nmine\n', 'a\ntheirs\n')).toEqual({ text: 'a\ntheirs\nmine\n', clean: true })
  })
  it('keeps both versions of a line changed on both, marked as unfinished', () => {
    const { text, clean } = mergeNotes(base, 'one\nMINE\nthree\nfour\nfive', 'one\nTHEIRS\nthree\nfour\nfive', 'TBD')
    expect(clean).toBe(false)
    expect(text).toContain('MINE\nTBD The other version:\nTHEIRS')
  })
  it('keeps everything when the starting point is unknown', () => {
    const { text } = mergeNotes(null, 'same\nmine', 'same\ntheirs')
    for (const line of ['same', 'mine', 'theirs']) expect(text.split('\n')).toContain(line)
  })
  it('accepts the same edit made twice', () => {
    expect(mergeNotes('a', 'b', 'b')).toEqual({ text: 'b', clean: true })
  })
})

it('uses the same fingerprints as Git', async () => {
  expect(await fingerprint(encode('hello\n'))).toBe('ce013625030ba8dba906f756967f9e9ca394464a')
})

it.each([
  ['CS 240/Notes.md', true], ['CS 240/images/a.png', true], ['markup.json', true], ['README.md', false],
  ['../x/y.md', false], ['CS/.history/x.md', false], ['CS/images/x.svg', false], ['a/b/c.md', false], ['.git/config.md', false],
])('isNotesFile(%s) is %s', (path, expected) => expect(isNotesFile(path)).toBe(expected))

describe('syncing two devices', () => {
  let dir: string
  let hub: FakeGitHub
  let mac: NoteStore
  let phone: NoteStore
  let count = 0
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sync-'))
    hub = new FakeGitHub()
    mac = new NoteStore(nodeDisk, dir)
    phone = new NoteStore(browserDisk(`phone-${count++}`), 'notes')
  })
  afterEach(() => rm(dir, { recursive: true, force: true }))

  const remote = () => gitHubFiles({ repo: 'me/notes', token: 'secret', branch: 'main' }, hub.fetch)
  const go = (store: NoteStore) => sync(store, remote())
  const text = async (store: NoteStore, note = 'Notes') => (await store.readNote('CS', note)).text
  const write = async (store: NoteStore, value: string, note = 'Notes') =>
    store.saveNote('CS', note, value, (await store.readNote('CS', note)).version)
  /** Both devices start with the same note. */
  const start = async (value: string) => {
    await mac.createCourse('CS')
    await write(mac, value)
    await go(mac)
    await go(phone)
  }

  it('starts from an empty repository and copies notes and images', async () => {
    const image = new Uint8Array([0, 255, 128, 10])
    await mac.createCourse('CS')
    await write(mac, 'π and 🎓\n')
    await mac.writeFile('CS/images/a.png', image, null)
    await go(mac)
    expect((await go(phone)).changed.sort()).toEqual(['CS/Notes.md', 'CS/images/a.png'])
    expect(await text(phone)).toBe('π and 🎓\n')
    expect([...(await phone.readFile('CS/images/a.png'))]).toEqual([...image])
    expect(await phone.files()).toEqual(await mac.files())
  })

  it('does nothing when nothing changed', async () => {
    await start('a')
    hub.requests = []
    expect(await go(mac)).toEqual({ changed: [], conflicts: [] })
    expect(hub.requests.every((r) => r.startsWith('GET'))).toBe(true)
  })

  it('combines separate edits made offline', async () => {
    await start('one\ntwo\nthree\nfour')
    await write(mac, 'ONE\ntwo\nthree\nfour')
    await write(phone, 'one\ntwo\nthree\nfour\nfive')
    await go(mac)
    await go(phone)
    await go(mac)
    expect(await text(mac)).toBe('ONE\ntwo\nthree\nfour\nfive')
    expect(await text(phone)).toBe(await text(mac))
  })

  it('keeps both versions when the same line changed, and settles', async () => {
    await start('one\ntwo')
    await write(mac, 'one\nMAC')
    await write(phone, 'one\nPHONE')
    await go(mac)
    expect((await go(phone)).conflicts).toEqual(['CS/Notes.md'])
    await go(mac)
    expect(await text(mac)).toContain('MAC')
    expect(await text(mac)).toContain('PHONE')
    const settled = await text(mac)
    await go(phone); await go(mac)
    expect(await text(phone)).toBe(settled)
    expect(await text(mac)).toBe(settled)
  })

  it('combines two notes that existed before syncing was set up', async () => {
    for (const [store, line] of [[mac, 'from mac'], [phone, 'from phone']] as const) {
      await store.createCourse('CS')
      await write(store, line)
      await go(store)
    }
    await go(mac)
    expect(await text(mac)).toContain('from mac')
    expect(await text(mac)).toContain('from phone')
    expect(await text(phone)).toBe(await text(mac))
  })

  it('passes on deletions, renames and removed courses', async () => {
    await start('a')
    await mac.createNote('CS', 'Extra')
    await go(mac); await go(phone)
    await phone.deleteNote('CS', 'Extra')
    await phone.renameNote('CS', 'Notes', 'Term 1')
    await go(phone); await go(mac)
    expect((await mac.listCourses())[0]!.notes.map((n) => n.name)).toEqual(['Term 1'])
    await mac.renameCourse('CS', 'cs')
    await go(mac); await go(phone)
    expect((await phone.listCourses()).map((c) => c.name)).toEqual(['cs'])
    await phone.deleteCourse('cs')
    await go(phone); await go(mac)
    expect(await mac.listCourses()).toEqual([])
  })

  it('keeps an edit when the other device deleted the note', async () => {
    await start('a')
    await mac.deleteNote('CS', 'Notes')
    await write(phone, 'a, improved')
    await go(mac); await go(phone); await go(mac)
    expect(await text(mac)).toBe('a, improved')
  })

  it('retries when another device syncs at the same moment', async () => {
    await start('one\ntwo\nthree')
    await write(mac, 'ONE\ntwo\nthree')
    await write(phone, 'one\ntwo\nTHREE')
    hub.beforeUpdate = async () => void (await go(phone))
    await go(mac)
    expect(hub.files['CS/Notes.md']).toBe('ONE\ntwo\nTHREE')
  })

  it('loses nothing when the connection drops at any point', async () => {
    for (let failAt = 1; failAt <= 14; failAt++) {
      const sub = await mkdtemp(join(dir, 'try-'))
      hub = new FakeGitHub()
      mac = new NoteStore(nodeDisk, sub)
      phone = new NoteStore(browserDisk(`drop-${failAt}`), 'notes')
      await start('one\ntwo\nthree')
      await write(mac, 'ONE\ntwo\nthree')
      await write(phone, 'one\ntwo\nthree\nfour')
      await go(mac)
      const real = hub.fetch
      let calls = 0
      const flaky = gitHubFiles({ repo: 'me/notes', token: 'secret', branch: 'main' }, async (u, i) => {
        const response = await real(u, i) // the request may arrive even if the answer doesn't
        if (++calls === failAt) throw new TypeError('dropped')
        return response
      })
      await sync(phone, flaky).catch(() => {})
      await go(phone); await go(mac)
      expect(await text(phone), `dropped at request ${failAt}`).toBe('ONE\ntwo\nthree\nfour')
      expect(await text(mac)).toBe('ONE\ntwo\nthree\nfour')
    }
  })

  it('does not overwrite a note edited while syncing', async () => {
    await start('a\nb\nc')
    await write(mac, 'A\nb\nc')
    await go(mac)
    const slow = remote()
    const read = slow.read
    let typed = false
    slow.read = async (sha) => {
      if (!typed) { typed = true; await write(phone, 'a\nb\nC') }
      return read(sha)
    }
    await sync(phone, slow)
    expect(await text(phone)).toBe('A\nb\nC')
  })

  it('combines practice from both devices, keeping the latest result', async () => {
    await start('a')
    const practice = (store: NoteStore, results: object) => store.writeFile('CS/practice.json', encode(JSON.stringify({ results })), null)
    const [one, two] = [{ got: true, at: '2026-12-01T10:00:00.000Z' }, { got: false, at: '2026-12-02T10:00:00.000Z' }]
    await practice(mac, { a: one, b: two })
    await practice(phone, { a: two, c: one })
    await go(mac); await go(phone); await go(mac)
    expect(JSON.parse(hub.files['CS/practice.json']!)).toEqual({ results: { a: two, b: two, c: one } })
    expect(await mac.files()).toEqual(await phone.files())
    await phone.deleteCourse('CS')
    await go(phone); await go(mac)
    expect(await mac.listCourses()).toEqual([])
  })

  it('combines gaps dismissed on both devices', async () => {
    await start('a')
    const dismiss = (store: NoteStore, id: string) => store.writeFile('CS/course.json', encode(`{"dismissed":["${id}"]}`), null)
    await dismiss(mac, 'x')
    await dismiss(phone, 'y')
    await go(mac); await go(phone); await go(mac)
    expect(JSON.parse(hub.files['CS/course.json']!)).toEqual({ dismissed: ['x', 'y'] })
    expect(await mac.files()).toEqual(await phone.files())
    await phone.deleteCourse('CS')
    await go(phone); await go(mac); await go(phone)
    expect(await mac.listCourses()).toEqual([])
    expect(await phone.listCourses()).toEqual([])
  })

  it('leaves other files in the repository alone', async () => {
    await start('a')
    expect(Object.keys(hub.files).sort()).toEqual(['CS/Notes.md', 'README.md'])
    await write(mac, 'b')
    await go(mac)
    expect(hub.files['README.md']).toContain('Notes')
  })

  it('explains connection problems, and refuses a public repository', async () => {
    await expect(connectGitHub('nonsense', 'secret', hub.fetch)).rejects.toThrow('owner/name')
    await expect(connectGitHub('me/notes', 'wrong', hub.fetch)).rejects.toThrow('access token')
    await expect(connectGitHub('me/other', 'secret', hub.fetch)).rejects.toThrow('can’t find')
    hub.isPrivate = false
    await expect(connectGitHub('me/notes', 'secret', hub.fetch)).rejects.toThrow('public')
    hub.isPrivate = true
    expect(await connectGitHub('https://github.com/me/notes.git', ' secret ', hub.fetch)).toEqual({ repo: 'me/notes', token: 'secret', branch: 'main' })
    hub.offline = true
    await expect(go(mac)).rejects.toMatchObject({ offline: true })
  })
})
