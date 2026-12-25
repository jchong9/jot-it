import { useCallback, useState } from 'react'
import { api, type Trash } from '../data/api.ts'
import type { Notebook } from './useNotebook.ts'

export type TrashActions = ReturnType<typeof useTrash>

/** Bringing back what was deleted, or deleting it for good. */
export function useTrash({ open, syncer, refresh, settle, openNote, openFirst, setProblem }: Notebook) {
  /** Deleted a moment ago, so it can be undone. */
  const [justDeleted, setJustDeleted] = useState<{ item: string; name: string } | null>(null)
  /** Everything deleted, once asked for. */
  const [found, setFound] = useState<Trash | null>(null)
  const load = useCallback(async () => setFound(await api.trash()), [])
  const forget = (items: string[]) => setJustDeleted((last) => (last && items.includes(last.item) ? null : last))

  /** Opens what comes back if asked to, or if no note is open. */
  async function restore(item: string, show = !open?.note) {
    if (show) await settle()
    const back = await api.restore(item)
    forget([item])
    syncer.current?.soon()
    const list = await refresh()
    if (show) await (back.note === null ? openFirst(list, back.course) : openNote({ course: back.course, note: back.note }))
    return back
  }

  const undo = () => restore(justDeleted!.item, true).catch((e: Error) => setProblem(e.message))

  async function deleteForever(items: string[]) {
    await api.deleteForever(items)
    forget(items)
  }

  return { found, load, justDeleted, setJustDeleted, undo, restore, deleteForever }
}
