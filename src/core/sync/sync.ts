import { courseDataMerge } from './courseData.ts'
import { type Bytes, decode, encode, fingerprint, isNotesFile } from './files.ts'
import { mergeNotes } from './merge.ts'

type Files = Record<string, string>

export interface LocalFiles {
  files(): Promise<Files>
  readFile(path: string): Promise<Bytes>
  writeFile(path: string, data: Bytes, expected: string | null): Promise<void>
  removeFile(path: string, expected: string): Promise<void>
  readSyncState(): Promise<Files>
  saveSyncState(state: Files): Promise<void>
}

export interface Change { path: string; data: Bytes | null }

export interface RemoteFiles {
  /** `head` names this exact state of the remote. */
  list(): Promise<{ head: string | null; files: Files }>
  /** Null only if the remote no longer has it. Connection problems must throw. */
  read(fingerprint: string): Promise<Bytes | null>
  /** Applies every change or none. Throws RemoteMoved if the remote is no longer at `head`. */
  push(head: string | null, changes: Change[]): Promise<void>
}

export class RemoteMoved extends Error {}

export interface SyncResult {
  /** Local files that were changed by syncing. */
  changed: string[]
  /** Notes where both versions of some lines were kept. */
  conflicts: string[]
}

const ATTEMPTS = 5

export async function sync(local: LocalFiles, remote: RemoteFiles, unfinished = '???'): Promise<SyncResult> {
  const changed = new Set<string>()
  const conflicts = new Set<string>()
  const base = await local.readSyncState()

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const { head, files } = await remote.list()
    const theirs: Files = Object.fromEntries(Object.entries(files).filter(([path]) => isNotesFile(path)))
    const mine = await local.files()
    const downloads: string[] = []
    const removals: string[] = []
    const merges: string[] = []
    const uploads: string[] = []
    let busy = false

    for (const path of new Set([...Object.keys(mine), ...Object.keys(theirs), ...Object.keys(base)])) {
      const [m, t, b] = [mine[path], theirs[path], base[path]]
      if (m === t) {
        if (m) base[path] = m
        else delete base[path]
      } else if (m === b) (t ? downloads : removals).push(path)
      else if (t === b) uploads.push(path)
      // Changed on both sides. An edit always wins over a deletion.
      else if (!m) downloads.push(path)
      else if (!t) uploads.push(path)
      else (path.endsWith('.md') || courseDataMerge(path) ? merges : downloads).push(path)
    }

    /** Skips a file being edited right now; the next round picks it up. */
    const apply = async (path: string, work: () => Promise<void>, now: string | undefined) => {
      try {
        await work()
      } catch (e) {
        if ((e as { code?: string }).code !== 'conflict') throw e
        busy = true
        return false
      }
      changed.add(path)
      if (now) base[path] = now
      else delete base[path]
      return true
    }

    // Removals go first, so renaming "bio" to "BIO" works where capitals are ignored.
    for (const path of removals) await apply(path, () => local.removeFile(path, mine[path]!), undefined)
    for (const path of downloads) {
      const data = await fetchCurrent(remote, theirs[path]!)
      await apply(path, () => local.writeFile(path, data, mine[path] ?? null), theirs[path])
    }
    for (const path of merges) {
      const start = base[path] ? await remote.read(base[path]) : null
      const [ours, other] = [await local.readFile(path), await fetchCurrent(remote, theirs[path]!)]
      if ((await fingerprint(ours)) !== mine[path]) { busy = true; continue }
      const texts = [start && decode(start), decode(ours), decode(other)] as const
      const merged = path.endsWith('.md') ? mergeNotes(...texts, unfinished)
        : { text: courseDataMerge(path)!(...texts), clean: true }
      const data = encode(merged.text)
      if (!(await apply(path, () => local.writeFile(path, data, mine[path]!), theirs[path]))) continue
      if (!merged.clean) conflicts.add(path)
      if ((await fingerprint(data)) !== theirs[path]) uploads.push(path)
    }
    // Recorded before uploading: if that fails, the next sync knows these are already combined.
    await local.saveSyncState(base)

    if (uploads.length) {
      const changes: Change[] = []
      const sent: [string, string | undefined][] = []
      const present = await local.files()
      for (const path of uploads) {
        const data = present[path] ? await local.readFile(path) : null
        changes.push({ path, data })
        sent.push([path, data ? await fingerprint(data) : undefined])
      }
      try {
        await remote.push(head, changes)
      } catch (e) {
        if (e instanceof RemoteMoved) continue
        throw e
      }
      for (const [path, print] of sent) {
        if (print) base[path] = print
        else delete base[path]
      }
      await local.saveSyncState(base)
    }
    if (!busy) return { changed: [...changed], conflicts: [...conflicts] }
  }
  return { changed: [...changed], conflicts: [...conflicts] }
}

async function fetchCurrent(remote: RemoteFiles, print: string): Promise<Bytes> {
  const data = await remote.read(print)
  if (!data) throw new Error('A synced file is missing. Syncing will try again.')
  return data
}
