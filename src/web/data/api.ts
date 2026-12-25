import type { Markup } from '../../core/parse/markup.ts'
import type { Bytes } from '../../core/sync/files.ts'
import type { CourseSummary, NoteContent } from '../../store/store.ts'
import type { Deleted, Place, Trash } from '../../store/trash.ts'
import { deviceApi } from './deviceApi.ts'
import { ConflictError } from './saver.ts'

export type { CourseSummary, Deleted, NoteContent, Place, Trash }

async function send(path: string, method: string, body?: BodyInit, type = 'application/json'): Promise<Response> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, { method, headers: { 'content-type': type }, body })
  } catch {
    throw new Error('Can’t reach Jot It. Check that it’s still running in your terminal.')
  }
  if (response.ok) return response
  const data = await response.json().catch(() => ({}))
  if (data.code === 'conflict') throw new ConflictError(data.current)
  throw Object.assign(new Error(data.message ?? 'Something went wrong. Check the terminal for details.'), { code: data.code })
}

const call = async <T>(path: string, method = 'GET', body?: unknown): Promise<T> =>
  (await send(path, method, body === undefined ? undefined : JSON.stringify(body))).json()

const course = (name: string) => `/courses/${encodeURIComponent(name)}`
const note = (c: string, n: string) => `${course(c)}/notes/${encodeURIComponent(n)}`
const file = (path: string, expected?: string | null) => `/file?${new URLSearchParams({ path, ...(expected ? { expected } : {}) })}`

/** Notes kept as files on this computer, through the local server. */
const serverApi = {
  markup: () => call<Markup>('/markup'),
  saveMarkup: (markup: Markup) => call<Markup>('/markup', 'PUT', markup),
  courses: () => call<CourseSummary[]>('/courses'),
  createCourse: (name: string): Promise<unknown> => call('/courses', 'POST', { name }),
  renameCourse: (from: string, name: string): Promise<unknown> => call(course(from), 'PATCH', { name }),
  /** Deleting gives the name it has in the trash, for `restore`. */
  deleteCourse: (name: string) => call<string>(course(name), 'DELETE'),
  createNote: (c: string, name: string): Promise<unknown> => call(`${course(c)}/notes`, 'POST', { name }),
  readNote: (c: string, n: string) => call<NoteContent>(note(c, n)),
  saveNote: (c: string, n: string, text: string, version: string, keepPrevious = false) =>
    call<{ version: string }>(note(c, n), 'PUT', { text, version, keepPrevious }).then((r) => r.version),
  renameNote: (c: string, from: string, name: string): Promise<unknown> => call(note(c, from), 'PATCH', { name }),
  deleteNote: (c: string, n: string) => call<string>(note(c, n), 'DELETE'),
  trash: () => call<Trash>('/trash'),
  /** Says where it went, as its name may have been taken since. */
  restore: (item: string) => call<Place>('/restore', 'POST', { item }),
  deleteForever: async (items: string[]): Promise<void> => void (await call('/trash', 'DELETE', { items })),

  files: () => call<Record<string, string>>('/files'),
  readFile: async (path: string): Promise<Bytes> => new Uint8Array(await (await send(file(path), 'GET')).arrayBuffer()),
  writeFile: async (path: string, data: Bytes, expected: string | null): Promise<void> =>
    void (await send(file(path, expected), 'PUT', data, 'application/octet-stream')),
  removeFile: async (path: string, expected: string): Promise<void> => void (await send(file(path, expected), 'DELETE')),
  readSyncState: () => call<Record<string, string>>('/sync-state'),
  saveSyncState: async (state: Record<string, string>): Promise<void> => void (await call('/sync-state', 'PUT', state)),
}

export type NotesApi = typeof serverApi

export const api: NotesApi = import.meta.env.VITE_PHONE ? deviceApi() : serverApi
