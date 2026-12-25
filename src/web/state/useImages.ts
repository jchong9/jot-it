import type { EditorView } from '@codemirror/view'
import { type RefObject, useCallback } from 'react'
import type { Bytes } from '../../core/sync/files.ts'
import { api } from '../data/api.ts'
import { insertBlock } from '../editor/commands.ts'
import { prepareImage } from '../editor/images.ts'
import type { Open } from './lastPlace.ts'

/** Pictures, which are kept in a folder beside the course's notes. */
export function useImages(view: RefObject<EditorView | null>, openRef: RefObject<Open | null>, course: string | undefined, onProblem: (message: string) => void) {
  /** Saves pictures with the course and puts them in the note. */
  const addImages = useCallback(async (files: File[]) => {
    const target = openRef.current
    try {
      for (const file of files) {
        const { name, data } = await prepareImage(file)
        await api.writeFile(`${target!.course}/images/${name}`, data, null)
        if (openRef.current === target && view.current) insertBlock(view.current, `![describe this](images/${name})`, 'describe this')
      }
    } catch (e) {
      onProblem((e as Error).message)
    }
  }, [view, openRef, onProblem])

  const loadImage = useCallback(async (name: string) =>
    new Blob([(await api.readFile(`${course}/images/${name}`)) as Bytes]), [course])

  return { addImages, loadImage }
}
