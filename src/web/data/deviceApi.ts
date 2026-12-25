import { browserDisk } from '../../store/browserDisk.ts'
import { NoteStore, StoreError } from '../../store/store.ts'
import type { NotesApi } from './api.ts'
import { ConflictError } from './saver.ts'

/** Notes kept inside this browser, for the phone version. Works without a connection. */
export function deviceApi(): NotesApi {
  const lock = <T>(work: () => Promise<T>): Promise<T> => navigator.locks.request('notes', work) as Promise<T>
  const store = new NoteStore(browserDisk(), 'notes', Date.now, lock)
  return {
    markup: () => store.readMarkup(),
    saveMarkup: (markup) => store.saveMarkup(markup),
    courses: () => store.listCourses(),
    createCourse: (name) => store.createCourse(name),
    renameCourse: (from, name) => store.renameCourse(from, name),
    deleteCourse: (name) => store.deleteCourse(name),
    createNote: (course, name) => store.createNote(course, name),
    readNote: (course, note) => store.readNote(course, note),
    saveNote: async (course, note, text, version, keepPrevious) => {
      try {
        return (await store.saveNote(course, note, text, version, keepPrevious)).version
      } catch (e) {
        if (e instanceof StoreError && e.code === 'conflict' && e.current) throw new ConflictError(e.current)
        throw e
      }
    },
    renameNote: (course, from, name) => store.renameNote(course, from, name),
    deleteNote: (course, note) => store.deleteNote(course, note),
    trash: () => store.listTrash(),
    restore: (item) => store.restore(item),
    deleteForever: (items) => store.deleteForever(items),
    files: () => store.files(),
    readFile: (path) => store.readFile(path),
    writeFile: (path, data, expected) => store.writeFile(path, data, expected),
    removeFile: (path, expected) => store.removeFile(path, expected),
    readSyncState: () => store.readSyncState(),
    saveSyncState: (state) => store.saveSyncState(state),
  }
}
