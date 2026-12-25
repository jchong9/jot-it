import { type Disk, parentPath } from './disk.ts'

interface Entry { path: string; data: Uint8Array<ArrayBuffer> | null } // null marks a folder

/** Ignores capitals, as the Mac file system does, so both devices agree on what a name clash is. */
const keyOf = (path: string) => path.normalize('NFC').toLowerCase()
const fail = (code: string, path: string) => Object.assign(new Error(`${code}: ${path}`), { code })

const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

/** Keeps files in the browser's own database (IndexedDB). */
export function browserDisk(name = 'note-organizer'): Disk {
  let opening: Promise<IDBDatabase> | null = null
  const open = () => opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('files')
    request.onsuccess = () => {
      // Phones may close the database in the background; reopen it when next needed.
      request.result.onclose = () => { opening = null }
      resolve(request.result)
    }
    request.onerror = () => { opening = null; reject(request.error) }
  })

  /** One transaction: either everything in `work` is stored or nothing is. */
  async function run<T>(mode: IDBTransactionMode, work: (files: IDBObjectStore) => Promise<T>): Promise<T> {
    const db = await open()
    const tx = db.transaction('files', mode, { durability: 'strict' })
    const finished = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('The browser couldn’t store this.'))
    })
    finished.catch(() => {})
    try {
      const result = await work(tx.objectStore('files'))
      await finished
      return result
    } catch (e) {
      try { tx.abort() } catch { /* already finished */ }
      throw e
    }
  }

  const get = (files: IDBObjectStore, path: string) => done<Entry | undefined>(files.get(keyOf(path)))
  const needParent = async (files: IDBObjectStore, path: string) => {
    const parent = parentPath(path)
    if (parent && (await get(files, parent))?.data !== null) throw fail('ENOENT', parent)
  }
  const below = (path: string) => IDBKeyRange.bound(`${keyOf(path)}/`, `${keyOf(path)}/\uffff`)

  return {
    makeDir: (path) => run('readwrite', async (files) => {
      if (await get(files, path)) throw fail('EEXIST', path)
      await needParent(files, path)
      await done(files.put({ path, data: null }, keyOf(path)))
    }),
    ensureDir: (path) => run('readwrite', async (files) => {
      const parts = path.split('/')
      for (let i = 1; i <= parts.length; i++) {
        const part = parts.slice(0, i).join('/')
        if (!(await get(files, part))) await done(files.put({ path: part, data: null }, keyOf(part)))
      }
    }),
    list: (path) => run('readonly', async (files) => {
      if ((await get(files, path))?.data !== null) throw fail('ENOENT', path)
      const entries = await done<Entry[]>(files.getAll(below(path)))
      return entries
        .filter((e) => !e.path.slice(path.length + 1).includes('/'))
        .map((e) => ({ name: e.path.slice(path.length + 1), dir: e.data === null }))
    }),
    read: (path) => run('readonly', async (files) => {
      const data = (await get(files, path))?.data
      if (!data) throw fail('ENOENT', path)
      return data
    }),
    write: (path, data, options) => run('readwrite', async (files) => {
      const current = await get(files, path)
      if (current && (options?.mustBeNew || current.data === null)) throw fail('EEXIST', path)
      await needParent(files, path)
      await done(files.put({ path: current?.path ?? path, data }, keyOf(path)))
    }),
    move: (from, to) => run('readwrite', async (files) => {
      const entry = await get(files, from)
      if (!entry) throw fail('ENOENT', from)
      await needParent(files, to)
      const inside = entry.data === null ? await done<Entry[]>(files.getAll(below(from))) : []
      const all = [entry, ...inside]
      for (const e of all) await done(files.delete(keyOf(e.path)))
      for (const e of all) {
        const path = to + e.path.slice(entry.path.length)
        await done(files.put({ path, data: e.data }, keyOf(path)))
      }
    }),
    remove: (path) => run('readwrite', async (files) => {
      if (!(await get(files, path))) throw fail('ENOENT', path)
      await done(files.delete(keyOf(path)))
    }),
    removeAll: (path) => run('readwrite', async (files) => {
      await done(files.delete(keyOf(path)))
      await done(files.delete(below(path)))
    }),
    exists: (path) => run('readonly', async (files) => Boolean(await get(files, path))),
  }
}
