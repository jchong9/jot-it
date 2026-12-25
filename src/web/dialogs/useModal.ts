import { useLayoutEffect, useRef } from 'react'

/** Opens a dialog over the rest of the app before it is first drawn, so changing dialogs never shows a gap. */
export function useModal() {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close() // gives the cursor back to where it was
  }, [])
  return ref
}
