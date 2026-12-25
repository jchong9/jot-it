/** Finding your place in Read, where each block's id says which line of the note it came from. */
const places = () => [...document.querySelectorAll<HTMLElement>('.reading [id^="line-"]')]
const lineOf = (place: HTMLElement) => Number(place.id.slice(5))

/** How far down the page is, or null when not reading. */
export const readScroll = () => document.querySelector('.reading')?.scrollTop ?? null

/** The first line on screen. */
export function topLineRead(): number | undefined {
  const top = document.querySelector('.reading')?.getBoundingClientRect().top ?? 0
  const first = places().find((p) => p.getBoundingClientRect().bottom > top)
  return first && lineOf(first)
}

/** Brings a line into view. False if the page hasn't been drawn yet. */
export function showLineRead(line: number, { center = false, flash = false } = {}): boolean {
  const all = places()
  const place = all.findLast((p) => lineOf(p) <= line) ?? all[0]
  if (!place) return false
  place.scrollIntoView({ block: center ? 'center' : 'start' })
  if (flash) place.animate([{ backgroundColor: 'var(--flash)' }, { backgroundColor: 'var(--flash)', offset: 0.5 }, { backgroundColor: 'transparent' }], 1800)
  return true
}
