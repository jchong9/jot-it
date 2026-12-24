import { useState } from 'react'
import { addName } from '../../core/edit/edits.ts'
import { conceptKey, displayName } from '../../core/parse/concepts.ts'
import { nameProblem } from '../../core/sync/files.ts'
import { api } from '../data/api.ts'
import type { DialogRequest } from '../dialogs/Dialog.tsx'
import { conceptsIn } from '../editor/analysis.ts'
import type { Notebook } from './useNotebook.ts'

const UNDO_DELETE = import.meta.env.VITE_PHONE
  ? 'You can undo this until you close the app.'
  : 'You can undo this. A copy also stays in the .trash folder inside your notes folder.'

const tidy = (name: string) => name.trim().normalize('NFC')

/** Checked while typing; saving checks again. */
const nameCheck = (taken: string[], what: string, own?: string) => (name: string) => {
  const typed = tidy(name)
  const same = (n: string) => n.toLowerCase() === typed.toLowerCase()
  return nameProblem(typed) ?? (taken.some((n) => n !== own && same(n)) ? `Another ${what} already has that name.` : null)
}

export type Requests = ReturnType<typeof useRequests>

/** Naming, renaming and deleting, each of which asks something first. */
export function useRequests({ courses, open, markup, view, syncer, refresh, settle, openNote, openFirst, editNote, setProblem }: Notebook) {
  const [dialog, setDialog] = useState<DialogRequest | null>(null)
  const [deleted, setDeleted] = useState<{ item: string; course: string; note: string | null } | null>(null)

  const giveName = (long: { name: string; note: string | null; line: number }, short: string) =>
    editNote(long.note ?? open!.note!, (t) => addName(t, long.line, long.name, short, markup))
  const giveShortName = (long: Parameters<typeof giveName>[0], short: string) =>
    void giveName(long, short).catch((e: Error) => setProblem(e.message))

  /** An undefined name may belong to a concept that is already defined. */
  const askWhichConcept = (name: string) => {
    const all = [...new Set(conceptsIn(view.current!).values())].sort((a, b) => a.name.localeCompare(b.name))
    setDialog({
      title: `“${name}” is another name for…`,
      detail: 'The name is added to that definition, so links with either name work.',
      field: { label: 'Concept', value: '', options: [{ value: '', label: 'Choose a concept' }, ...all.map((c, i) => ({ value: String(i), label: displayName(c.name) }))] },
      action: 'Save name', run: async (index) => {
        if (!index) throw new Error('Choose the concept it belongs to.')
        await giveName(all[Number(index)]!, name)
      },
    })
  }
  const askOtherName = (key: string) => {
    const known = conceptsIn(view.current!)
    const concept = known.get(key)!
    const shown = displayName(concept.name)
    setDialog({
      title: `Another name for ${shown}`,
      detail: 'Links, search and the map will treat both names as the same concept.',
      field: { label: 'Name', value: '' }, action: 'Add name',
      run: async (name) => {
        const taken = known.get(conceptKey(name))
        if (taken === concept) throw new Error(`${shown} already has that name.`)
        // A concept of its own is joined to this one. A name it has borrowed can't be.
        if (taken && conceptKey(taken.name) !== conceptKey(name)) throw new Error(`That is already a name for ${displayName(taken.name)}.`)
        await giveName(concept, name)
      },
    })
  }

  const createCourse = async (name: string) => {
    await settle()
    await api.createCourse(name)
    await openFirst(await refresh(), tidy(name))
  }

  const courseCheck = (own?: string) => nameCheck(courses?.map((c) => c.name) ?? [], 'course', own)
  const noteCheck = (course: string, own?: string) =>
    nameCheck(courses?.find((c) => c.name === course)?.notes.map((n) => n.name) ?? [], 'note in this course', own)

  const ask = {
    newCourse: () => setDialog({
      title: 'New course', field: { label: 'Course name', value: '' }, action: 'Create course', check: courseCheck(), run: createCourse,
    }),
    newNote: (course: string) => setDialog({
      title: `New note in ${course}`,
      detail: 'Use one note for the whole course, or a separate note for each lecture.',
      field: { label: 'Note name', value: '' },
      action: 'Create note', check: noteCheck(course),
      run: async (name) => {
        await settle()
        await api.createNote(course, name)
        await refresh()
        await openNote({ course, note: tidy(name) })
      },
    }),
    renameNote: (course: string, note: string) => setDialog({
      title: 'Rename note', field: { label: 'Note name', value: note }, action: 'Rename', check: noteCheck(course, note),
      run: async (name) => {
        await settle()
        await api.renameNote(course, note, name)
        await refresh()
        await openNote({ course, note: tidy(name) })
      },
    }),
    renameCourse: (course: string, note: string | null) => setDialog({
      title: 'Rename course', field: { label: 'Course name', value: course }, action: 'Rename', check: courseCheck(course),
      run: async (name) => {
        await settle()
        await api.renameCourse(course, name)
        await refresh()
        await openNote({ course: tidy(name), note })
      },
    }),
    deleteNote: (course: string, note: string) => setDialog({
      title: `Delete “${note}”?`,
      detail: UNDO_DELETE,
      action: 'Delete note', danger: true,
      run: async () => {
        await settle()
        const item = await api.deleteNote(course, note)
        setDeleted({ item, course, note })
        await openFirst(await refresh(), course)
      },
    }),
    deleteCourse: (course: string) => setDialog({
      title: `Delete ${course} and all its notes?`,
      detail: UNDO_DELETE,
      action: 'Delete course', danger: true,
      run: async () => {
        await settle()
        const item = await api.deleteCourse(course)
        setDeleted({ item, course, note: null })
        await openFirst(await refresh())
      },
    }),
  }

  async function undoDelete() {
    const { item, course, note } = deleted!
    try {
      await settle()
      await api.restore(item, course, note)
      setDeleted(null)
      syncer.current?.soon()
      const list = await refresh()
      await (note === null ? openFirst(list, course) : openNote({ course, note }))
    } catch (e) {
      setProblem((e as Error).message)
    }
  }

  return { dialog, setDialog, deleted, setDeleted, undoDelete, createCourse, giveName, giveShortName, askWhichConcept, askOtherName, ...ask }
}
