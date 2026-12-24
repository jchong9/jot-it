import { useSyncExternalStore } from 'react'
import { remembered } from '../data/remembered.ts'

/** `auto` follows the device. */
export type Look = 'auto' | 'light' | 'dark'
// public/look.js reads this one before the page is drawn.
const chosen = remembered<Look>('look', (saved) => (saved === 'light' || saved === 'dark' ? saved : 'auto'))
const device = matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

export const look = chosen.get
const isDark = () => (look() === 'auto' ? device.matches : look() === 'dark')

/** Colors the phone's status bar to match. */
function paintBar() {
  document.querySelector('meta[name="theme-color"]')!.setAttribute('content', isDark() ? '#1e2540' : '#dbe4ee')
}

export function setLook(next: Look) {
  chosen.set(next)
  if (next === 'auto') delete document.documentElement.dataset.look
  else document.documentElement.dataset.look = next
  paintBar()
  listeners.forEach((l) => l())
}

device.addEventListener('change', () => { paintBar(); listeners.forEach((l) => l()) })
paintBar()

/** For what can't follow the stylesheet by itself. */
export const useDark = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, isDark)
