import { useEffect, useRef } from 'react'

/** Opens a dialog over the rest of the app as soon as it is on the page. */
export function useModal() {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current?.showModal(), [])
  return ref
}
