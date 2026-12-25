import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { newLectureHeading } from '../../core/parse/lectures.ts'
import type { PlacedConcept } from '../../core/parse/concepts.ts'
import type { Place } from '../../core/parse/text.ts'
import { appendLecture } from '../editor/commands.ts'
import { cursorShown, goToCursor, goToLine, topLine } from '../editor/navigation.ts'
import type { Open } from './lastPlace.ts'
import { readScroll, showLineRead, topLineRead } from './readingPlace.ts'
import type { Notebook } from './useNotebook.ts'

/** The screens for studying a course, in the sidebar's order. Each one is drawn by StudyScreens. */
export const STUDY_SCREENS = { overview: 'Overview', map: 'Map', practice: 'Practice', gaps: 'Gaps' } as const
export type StudyScreen = keyof typeof STUDY_SCREENS
/** These cover more than the open note. */
export type Wide = StudyScreen | 'search'
export type Screen = 'write' | 'read' | Wide
export const TITLES: Partial<Record<Screen, string>> = { ...STUDY_SCREENS, search: 'Search' }
const isWide = (screen: Screen): screen is Wide => screen !== 'write' && screen !== 'read'
export const isStudyScreen = (screen: Screen): screen is StudyScreen => Object.hasOwn(STUDY_SCREENS, screen)

/** Where a wider screen was opened from, to go back to. */
interface Origin { at: Open; screen: Screen; name: string; line?: number; scroll: number | null; cameFrom: Wide | null }

/** How to arrive at a line: ready to write, centered, briefly lit, or without moving the cursor. */
interface Arrival { write?: boolean; center?: boolean; flash?: boolean; look?: boolean }
/** Without a line, back to the cursor. */
interface Jump extends Arrival { line?: number; /** The line to mark in the sidebar, if not that one. */ mark?: number }

function today() {
  const d = new Date()
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

export type Navigation = ReturnType<typeof useNavigation>

/** Which screen is showing, and getting to a place in the notes and back. */
export function useNavigation({ view, courses, open, lectures, line, setLine, openNote, openFirst, refresh }: Notebook) {
  const [screen, setScreen] = useState<Screen>('write')
  const reading = screen === 'read'
  const wholeCourse = isWide(screen)
  /** The whole-course screen that a place was opened from. */
  const [cameFrom, setCameFrom] = useState<Wide | null>(null)
  const [searchedFrom, setSearchedFrom] = useState<Origin | null>(null)
  /** The note you left for this course's study screens, if you were in one. */
  const [studiedFrom, setStudiedFrom] = useState<Origin | null>(null)
  /** Where to go once the screen is showing. */
  const [jump, setJump] = useState<Jump | null>(null)
  /** How many moves can be undone, or null when not arranging. */
  const [moves, setMoves] = useState<number | null>(null)
  const [listShown, setListShown] = useState(false)
  /** Where Read was opened, to tell whether you have moved since. */
  const readFrom = useRef(0)
  const pageScroll = useRef<number | null>(null)
  const current = lectures.findLast((l) => l.line <= line)

  /** Changes the screen, leaving nothing of the last one behind. */
  function show(to: Screen, from: Wide | null = null) {
    setScreen(to)
    setMoves(null)
    setCameFrom(from)
    setListShown(false)
  }

  /** Does something in a note, opening it first if need be. A note that can't be opened says so itself. */
  function openThen({ course, note }: Open, then: () => void) {
    if (course === open?.course && note === open.note) return then()
    void openNote({ course, note }).then(() => { then(); return refresh() }).catch(() => {})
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
      if (showLineRead(target, jump)) readFrom.current = readScroll()!
      else if (Date.now() < giveUp) frame = requestAnimationFrame(find)
    }
    find() // at once if it can, so the top of the page never flashes by
    return () => cancelAnimationFrame(frame)
  }, [jump])

  /** Opens a note from a list, at a line or where you last were in it. */
  function goToNote(at: Open, line?: number) {
    setListShown(false)
    openThen(at, () => {
      show(wholeCourse ? 'write' : screen)
      if (line !== undefined) setJump({ line })
    })
  }

  /** Opens another course on the same screen. The list stays, to choose from it. */
  async function openCourse(course: string) {
    setCameFrom(null)
    if (screen === 'search') setScreen('write')
    await openFirst(courses!, course)
    setStudiedFrom(null)
    await refresh()
  }

  const goTo = (place: Place, to: Screen, from: Wide | null, arrival?: Arrival, course = open!.course) =>
    openThen({ course, note: place.note }, () => {
      show(to, from)
      setJump({ line: place.line, ...arrival })
    })

  /** Opens a place from a wider screen, with a way back to the same spot. */
  function openFrom(from: Wide, place: Place, course?: string) {
    pageScroll.current = document.querySelector('.page')?.scrollTop ?? null
    if (from === 'gaps') goTo(place, 'write', from, { write: true, center: true }, course)
    else goTo(place, 'read', from, { center: from !== 'overview', flash: true }, course)
  }

  const goBack = () => show(cameFrom!)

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
    } else {
      const moved = reading && Math.abs(readScroll()! - readFrom.current) > 40
      setJump({ line: moved ? topLineRead() : undefined })
    }
    setScreen(to)
  }

  function visit(concept: PlacedConcept) {
    const note = concept.note ?? open?.note
    if (!note) return
    if (isWide(screen)) openFrom(screen, { note, line: concept.line })
    else goTo({ note, line: concept.line }, screen, cameFrom)
  }

  /** What to call the place that is open. */
  const placeName = current?.title || open?.note || open?.course

  /** This screen and the place on it. */
  function here(): Origin | null {
    const v = view.current
    return open && {
      at: open, screen, cameFrom,
      name: isStudyScreen(screen) ? screen : placeName!,
      line: reading ? topLineRead() : screen === 'write' && open.note && v && !cursorShown(v) ? topLine(v) : undefined,
      scroll: document.querySelector('.page')?.scrollTop ?? null,
    }
  }

  function goWide(to: Wide) {
    if (!wholeCourse) setStudiedFrom(here())
    show(to)
  }

  function search() {
    if (screen !== 'search') setSearchedFrom(here())
    goWide('search')
  }

  const from = screen === 'search' ? searchedFrom : studiedFrom?.at.course === open?.course ? studiedFrom : null
  /** Null if it was deleted or renamed since. */
  const origin = courses?.some((c) => c.name === from?.at.course && (from.at.note === null || c.notes.some((n) => n.name === from.at.note))) ? from : null
  /** What a wider screen leads back to. A search always can; a study screen only if you came from a note. */
  const leadsTo = wholeCourse ? origin?.name ?? (screen === 'search' ? placeName : undefined) : undefined

  /** From a wider screen back to where it was opened, even if another note was opened from it since. */
  function leaveWide() {
    if (!origin) return switchTo('write')
    openThen(origin.at, () => {
      pageScroll.current = origin.scroll
      show(origin.screen, origin.cameFrom)
      if (!isWide(origin.screen)) setJump({ line: origin.line, look: true })
    })
  }

  /** Adds a lecture to the end of the open note, ready to be named. */
  function newLecture() {
    if (!view.current || !open?.note) return
    const elsewhere = courses?.find((c) => c.name === open.course)?.notes.filter((n) => n.name !== open.note) ?? []
    const numbers = [...lectures, ...elsewhere.flatMap((n) => n.lectures)].map((l) => l.number)
    // The editor has to be showing already, or a phone won't open its keyboard.
    flushSync(() => show('write'))
    appendLecture(view.current, newLectureHeading(numbers, today()))
  }

  function arrange() {
    show('write')
    setMoves(0)
  }

  /** A note has just been put in the editor. */
  function arrived(at: number) {
    setMoves(null)
    setJump({ line: at, center: at > 1 })
  }

  return {
    screen, reading, wholeCourse, current, cameFrom, leadsTo, moves, setMoves, listShown, setListShown,
    openCourse, goToNote, openFrom, goBack, goWide, search, leaveWide, switchTo, visit, newLecture, arrange, followReading, arrived,
  }
}
