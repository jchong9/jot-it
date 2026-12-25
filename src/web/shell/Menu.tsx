import { type ReactNode, useEffect, useRef } from 'react'

interface Props { className?: string; label: string; title: ReactNode; onOpen?: () => void; children: ReactNode }

/** A button that opens a list under it. Choosing something, Escape, or pressing elsewhere closes it. */
export function Menu({ className = '', label, title, onOpen, children }: Props) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const close = (e: Event) => {
      const menu = ref.current!
      if (!menu.open || (e instanceof KeyboardEvent ? e.key !== 'Escape' : menu.contains(e.target as Element))) return
      menu.open = false
      if (e instanceof KeyboardEvent) menu.querySelector('summary')?.focus()
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [])
  return (
    <details className={`menu ${className}`} ref={ref} onToggle={() => { if (ref.current?.open) onOpen?.() }}>
      <summary aria-label={label}>{title}</summary>
      <div onClick={(e) => { if ((e.target as Element).closest('button')) ref.current!.open = false }}>{children}</div>
    </details>
  )
}
