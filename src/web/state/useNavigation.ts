import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PlacedConcept } from '../../core/parse/concepts.ts'
import type { Place } from '../../core/parse/text.ts'
import { cursorShown, goToCursor, goToLine, topLine } from '../editor/navigation.ts'
import type { Notebook } from './useNotebook.ts'

/** The screens for studying a course, in the sidebar's order. Each one is drawn by StudyScreens. */
export const STUDY_SCREENS = { overview: 'Overview', map: 'Map', practice: 'Practice', gaps: 'Gaps' } as const
export type StudyScreen = keyof typeof STUDY_SCREENS
/** These cover more than the open note. */
export type Wide = StudyScreen | 'search'
export type Screen = 'write' | 'read' | Wide
export const TITLES: Partial<Record<Screen, string>> = { ...STUDY_SCREENS, search: 'Search' }
export const isStudyScreen = (screen: Screen): screen is StudyScreen => Object.hasOwn(STUDY_SCREENS, screen)

interface Arrival { write?: boolean; center?: boolean; flash?: boolean }
export type Navigation = ReturnType<typeof useNavigation>

/** Which screen is showing, and getting to a place in the notes and back. */
export function useNavigation({ view, open, lectures, line, setLine, openNote, refresh }: Notebook) {
  const [screen, setScreen] = useState<Screen>('write')
  const reading = screen === 'read'
  const wholeCourse = screen !== 'write' && screen !== 'read'
  /** The whole-course screen that a place was opened from. */
  const [cameFrom, setCameFrom] = useState<Wide | null>(null)
  /** Where to go once the screen is showing; without a line, back to the cursor. */
  const [jump, setJump] = useState<{ line?: number; /** The line to mark in the sidebar, if not that one. */ mark?: number; write?: boolean; center?: boolean; flash?: boolean } | null>(null)
  /** How many moves can be undone, or null when not arranging. */
  const [moves, setMoves] = useState<number | null>(null)
  const [listShown, setListShown] = useState(false)
  /** Where Read was opened, to tell whether you have moved since. */
  const readFrom = useRef(0)
  const pageScroll = useRef<number | null>(null)
  const current = lectures.findLast((l) => l.line <= line)

  const jumpTo = (line: number) => {
    setMoves(null)
    setCameFrom(null)
    if (wholeCourse) setScreen('write')
    setJump({ line })
  }

  // Runs once the right screen is showing.
  useEffect(() => {
    if (!jump) return
    if (!reading) {
      if (!view.current) return
      if (jump.line === undefined) goToCursor(view.current)
      else goToLine(view.current, jump.line, jump)
      return
    }
    const target = jump.line ?? line
    setLine(jump.mark ?? target)
    let frame = 0
    const giveUp = Date.now() + 3000
    const find = () => {
      const places = [...document.querySelectorAll<HTMLElement>('.reading [id^="line-"]')]
      if (places.length) {
        const place = places.findLast((p) => Number(p.id.slice(5)) <= target) ?? places[0]!
        place.scrollIntoView({ block: jump.center ? 'center' : 'start' })
        if (jump.flash) place.animate([{ backgroundColor: 'var(--flash)' }, { backgroundColor: 'var(--flash)', offset: 0.5 }, { backgroundColor: 'transparent' }], 1800)
      }
      if (places.length) readFrom.current = document.querySelector('.reading')!.scrollTop
      else if (Date.now() < giveUp) frame = requestAnimationFrame(find)
    }
    frame = requestAnimationFrame(find)
    return () => cancelAnimationFrame(frame)
  }, [jump])

  /** Opens a place in any of the course's notes. */
  const goTo = (place: Place, to: Screen, options?: Arrival, course = open?.course) => {
    if (!course) return
    const arrive = () => {
      setMoves(null)
      setScreen(to)
      setJump({ line: place.line, ...options })
    }
    if (place.note === open?.note && course === open.course) return arrive()
    void openNote({ course, note: place.note }).then(() => { arrive(); return refresh() }).catch(() => {})
  }

  /** Opens a place from a wider screen, with a way back to the same spot. */
  const openFrom = (from: Wide, place: Place, course?: string) => {
    pageScroll.current = document.querySelector('.page')?.scrollTop ?? null
    setCameFrom(from)
    goTo(place, from === 'gaps' ? 'write' : 'read', from === 'gaps' ? { write: true, center: true } : { center: from !== 'overview', flash: true }, course)
  }

  function goBack() {
    setScreen(cameFrom!)
    setMoves(null)
    setCameFrom(null)
  }

  useLayoutEffect(() => {
    if (!wholeCourse || pageScroll.current === null) return
    const page = document.querySelector('.page')
    if (page) page.scrollTop = pageScroll.current
    pageScroll.current = null
  }, [screen])

  /** Keeps the open lecture marked in the sidebar while reading. */
  function followReading(page: HTMLElement) {
    if (!lectures.length || Math.abs(page.scrollTop - readFrom.current) < 4) return // you were just brought here
    const top = page.getBoundingClientRect().top + page.clientHeight / 3
    const past = lectures.filter((l) => (document.getElementById(`line-${l.line}`)?.getBoundingClientRect().top ?? Infinity) <= top).at(-1)
    const next = past?.line ?? 1
    if (current?.line !== past?.line) setLine(next)
  }

  function switchTo(to: 'write' | 'read') {
    if (screen === to) return
    if (to === 'read') {
      const v = screen === 'write' ? view.current : null
      setJump(v ? { line: topLine(v), mark: cursorShown(v) ? line : undefined } : {})
    }
    else {
      const page = screen === 'read' ? document.querySelector('.reading') : null
      const top = page?.getBoundingClientRect().top ?? 0
      const first = page && Math.abs(page.scrollTop - readFrom.current) > 40
        ? [...page.querySelectorAll<HTMLElement>('[id^="line-"]')].find((p) => p.getBoundingClientRect().bottom > top) : null
      setJump({ line: first ? Number(first.id.slice(5)) : undefined })
    }
    setScreen(to)
  }

  function visit(concept: PlacedConcept) {
    const note = concept.note ?? open?.note
    if (!note) return
    if (wholeCourse) openFrom(screen, { note, line: concept.line })
    else goTo({ note, line: concept.line }, screen)
  }

  const goWide = (to: Wide) => { setScreen(to); setMoves(null); setCameFrom(null); setListShown(false) }

  /** A note has just been put in the editor. */
  function arrived(at: number) {
    setMoves(null)
    setJump({ line: at, center: at > 1 })
  }

  return {
    screen, setScreen, reading, wholeCourse, cameFrom, setCameFrom, moves, setMoves, listShown, setListShown, current,
    jumpTo, goTo, openFrom, goBack, goWide, switchTo, followReading, visit, arrived,
  }
}
