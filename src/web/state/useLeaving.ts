import { type RefObject, useEffect } from 'react'
import type { NoteFile } from '../data/noteFile.ts'

/** Saves when you leave the window, warns if that would lose text, and says when you are back. */
export function useLeaving(file: RefObject<NoteFile | null>, onReturn: () => void) {
  useEffect(() => {
    const closing = (e: BeforeUnloadEvent) => {
      if (!file.current?.dirty) return
      void file.current.flush()
      e.preventDefault()
    }
    const hidden = () => { if (document.hidden && file.current?.dirty) void file.current.flush() }
    addEventListener('beforeunload', closing)
    addEventListener('focus', onReturn)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      removeEventListener('beforeunload', closing)
      removeEventListener('focus', onReturn)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [file, onReturn])
}
