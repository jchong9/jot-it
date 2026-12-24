import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import type { PlacedConcept } from '../../core/parse/concepts.ts'
import type { NoteText } from '../../core/parse/text.ts'
import { findGaps, type Gap } from '../../core/study/gaps.ts'
import { buildMap } from '../../core/study/map.ts'
import { buildOverview } from '../../core/study/overview.ts'
import { buildDeck, type Card, type Progress, progressOf } from '../../core/study/practice.ts'
import type { CourseNotes } from '../../core/study/search.ts'
import { type CourseInfo, readCourseInfo, writeCourseInfo } from '../../core/sync/courseInfo.ts'
import { decode } from '../../core/sync/files.ts'
import { mergeResults, readResults, type Results, writeResults } from '../../core/sync/results.ts'
import { api } from '../data/api.ts'
import { changeFile } from '../data/changeFile.ts'
import { rememberedSwitch } from '../data/remembered.ts'
import { conceptsIn } from '../editor/analysis.ts'
import { lastChoices } from './practiceChoices.ts'
import type { Screen } from './useNavigation.ts'
import type { Notebook } from './useNotebook.ts'

export type CourseData = ReturnType<typeof useCourseData>
const hintsShown = rememberedSwitch('hints', false)

/** For a file that may not be there. */
const missing = (e: { code?: string }) => { if (e.code !== 'missing') throw e; return null }

/** What the study screens show, worked out from the open course's notes. Each is only built while its screen is open. */
export function useCourseData({ courses, open, text, line, markup, view, syncer, setProblem }: Notebook, screen: Screen) {
  /** Include possible gaps. */
  const [hints, setHints] = useState(hintsShown.get)
  const [choices, setChoices] = useState(lastChoices.get)
  const [courseData, setCourseData] = useState<{ name: string; notes: NoteText[]; info: CourseInfo; results: Results } | null>(null)
  /** Results not on disk yet, by course. */
  const unsaved = useRef<Record<string, Results>>({})
  const recording = useRef<Promise<void>>(Promise.resolve())

  const concepts = useMemo(
    () => (screen !== 'write' && view.current && open?.note ? new Map(conceptsIn(view.current)) : new Map<string, PlacedConcept>()),
    [screen, text, courses, open, markup],
  )

  // The overview and gaps need the text of every note in the course.
  useEffect(() => {
    const course = courses?.find((c) => c.name === open?.course)
    if (!course) return
    let gone = false
    void (async () => {
      const [results, info, ...texts] = await Promise.all([
        api.readFile(`${course.name}/practice.json`).then(decode).catch(missing),
        api.readFile(`${course.name}/course.json`).then(decode).catch(missing),
        ...course.notes.map((n) => api.readNote(course.name, n.name).then((r) => r.text).catch(missing)),
      ])
      if (gone) return
      const notes = course.notes.flatMap((n, i) => (texts[i] == null ? [] : [{ name: n.name, text: texts[i] }]))
      // Never older than what was just marked.
      setCourseData((d) => ({ name: course.name, notes, info: readCourseInfo(info), results: mergeResults(readResults(results), d?.name === course.name ? d.results : {}) }))
    })().catch((e: Error) => { if (!gone) setProblem(e.message) })
    return () => { gone = true }
  }, [courses, open])

  const settled = useDeferredValue(text) // typing comes first
  const courseNotes = useMemo(
    () => (courseData && courseData.name === open?.course ? courseData.notes.map((n) => (n.name === open.note ? { ...n, text: settled } : n)) : []),
    [courseData, open, settled],
  )
  const [gaps, dismissed] = useMemo(() => {
    const ignored = new Set(courseData?.info.dismissed)
    const all = findGaps(courseNotes, markup).filter((g) => hints || !g.hint)
    return [all.filter((g) => !ignored.has(g.id)), all.filter((g) => ignored.has(g.id))]
  }, [courseNotes, courseData, hints, markup])
  // The line being written isn't a gap yet, nor a question whose answer is being started.
  const answering = /^\s*-\s*$/.test(text.split('\n')[line - 1] ?? '')
  const gapCount = gaps.filter((g) => screen !== 'write' || g.note !== open?.note || (g.line !== line && !(answering && g.rule === 'question' && g.line === line - 1))).length
  const overview = useMemo(
    () => (screen === 'overview' ? buildOverview(courseNotes, markup) : null),
    [screen, courseNotes, markup],
  )

  const map = useMemo(() => (screen === 'map' || screen === 'practice' ? buildMap(courseNotes, markup) : null), [screen, courseNotes, markup])

  const progress = useMemo(() => {
    if (screen !== 'map' || !map || courseData?.name !== open?.course) return new Map<string, Progress>()
    return progressOf([false, true].flatMap((reversed) => buildDeck(courseNotes, markup, map, reversed).cards), courseData!.results)
  }, [screen, map, courseData])
  const deck = useMemo(() => (screen === 'practice' && map && courseData?.name === open?.course ? buildDeck(courseNotes, markup, map, choices.reversed) : null), [screen, map, choices.reversed])

  async function setDismissed(gap: Gap, on: boolean) {
    const name = open!.course
    await changeFile(`${name}/course.json`, (old) => {
      const others = readCourseInfo(old).dismissed.filter((id) => id !== gap.id)
      return writeCourseInfo({ dismissed: on ? [...others, gap.id] : others })
    }).then((text) => {
      setCourseData((d) => (d?.name === name ? { ...d, info: readCourseInfo(text) } : d))
      syncer.current?.soon(1000)
    }).catch((e: Error) => setProblem(e.message))
  }

  function record(card: Card, got: boolean) {
    const name = open!.course
    const result = { [card.id]: { got, at: new Date().toISOString() } }
    unsaved.current[name] = { ...unsaved.current[name], ...result }
    setCourseData((d) => (d?.name === name ? { ...d, results: mergeResults(d.results, result) } : d))
    // One at a time. What couldn't be saved is tried again with the next card. The regular sync sends them on.
    recording.current = recording.current.then(async () => {
      const mine = { ...unsaved.current[name] }
      if (!Object.keys(mine).length) return
      await changeFile(`${name}/practice.json`, (old) => writeResults(mergeResults(readResults(old), mine)))
      unsaved.current[name] = Object.fromEntries(Object.entries(unsaved.current[name]!).filter(([id, r]) => mine[id] !== r))
    }).catch((e: Error) => setProblem(`Your practice results aren’t saved yet. ${e.message}`))
  }

  const showHints = (on: boolean) => { hintsShown.set(on); setHints(on) }

  return {
    hints, showHints, choices, setChoices,
    courseNotes, concepts, gaps, dismissed, gapCount, overview, map, progress, deck, results: courseData?.results ?? {}, setDismissed, record,
  }
}

/** Every course's notes, once searching. What is open comes first, as it is right now. */
export function useLibrary({ courses, open, text, setProblem }: Notebook, screen: Screen) {
  const [library, setLibrary] = useState<CourseNotes[] | null>(null)
  const settled = useDeferredValue(text)
  useEffect(() => {
    if (screen !== 'search' || !courses) return
    let gone = false
    void Promise.all(courses.map(async (c) => ({
      course: c.name,
      notes: (await Promise.all(c.notes.map((n) => api.readNote(c.name, n.name).then((r) => ({ name: n.name, text: r.text })).catch(missing)))).filter((n) => n !== null),
    }))).then((all) => { if (!gone) setLibrary(all) }, (e: Error) => { if (!gone) setProblem(e.message) })
    return () => { gone = true }
  }, [screen, courses])
  return useMemo(() => library && [
    ...library.filter((c) => c.course === open?.course).map((c) => ({ ...c, notes: c.notes.map((n) => (n.name === open?.note ? { ...n, text: settled } : n)) })),
    ...library.filter((c) => c.course !== open?.course),
  ], [library, open, settled])
}
