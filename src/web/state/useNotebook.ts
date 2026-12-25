import { EditorView } from '@codemirror/view'
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { PlacedConcept } from '../../core/parse/concepts.ts'
import { type Lecture, parseLectures } from '../../core/parse/lectures.ts'
import { DEFAULT_MARKUP, type Markup } from '../../core/parse/markup.ts'
import { api, type CourseSummary, type NoteContent } from '../data/api.ts'
import { NoteFile } from '../data/noteFile.ts'
import type { SaveState } from '../data/saver.ts'
import { setElsewhere, setMarkup as setEditorMarkup } from '../editor/analysis.ts'
import { type Applied, appliedAt } from '../editor/applied.ts'
import { rearrange, replaceText } from '../editor/changes.ts'
import { createState } from '../editor/createState.ts'
import { lastLine, lastOpen, type Open, rememberLine } from './lastPlace.ts'
import { useImages } from './useImages.ts'
import { useLeaving } from './useLeaving.ts'
import { useSyncing } from './useSyncing.ts'

/** What the rest of the app does when something happens in the open note. */
export interface NotebookEvents {
  /** A note is in the editor. `line` is where you last were in it. */
  onShown: (line: number) => void
  onVisit: (concept: PlacedConcept) => void
  onShortName: (long: PlacedConcept, short: string) => void
  onOtherName: (name: string) => void
  /** A table was tapped. */
  onTable: (at: number) => void
}
export type Notebook = ReturnType<typeof useNotebook>

/** The courses and the note being edited. NoteFile saves it, and useSyncing shares it with your other devices. */
export function useNotebook(events: RefObject<NotebookEvents>) {
  const [courses, setCourses] = useState<CourseSummary[] | null>(null)
  const [open, setOpen] = useState<Open | null>(null)
  const [text, setText] = useState('')
  const [lectures, setLectures] = useState<Lecture[]>([])
  const [line, setLine] = useState(1)
  /** What the tools have already done where the cursor is. */
  const [applied, setApplied] = useState<Applied[]>([])
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [problem, setProblem] = useState('')
  const [markup, setMarkup] = useState<Markup>(DEFAULT_MARKUP)
  const view = useRef<EditorView | null>(null)
  /** The same as `markup`, for work that outlives a render. */
  const markupRef = useRef<Markup>(DEFAULT_MARKUP)
  const file = useRef<NoteFile | null>(null)
  /** The same as `open`, for work that outlives a render. */
  const openRef = useRef<Open | null>(null)
  const latestOpen = useRef(0)

  const { syncer, syncStatus } = useSyncing({
    before: async () => { if (file.current?.dirty) await file.current.flush() },
    after: async ({ changed, conflicts }) => {
      if (changed.includes('markup.json')) applyMarkup(await api.markup())
      if (changed.length) await pickUp()
      if (conflicts.length) {
        setProblem(`Some lines were changed on two devices in ${conflicts.map((c) => c.replace(/\.md$/, '')).join(', ')}. Both versions are in the note, marked as unfinished.`)
      }
    },
    unfinished: () => markupRef.current.unfinished[0],
  })
  const { addImages, loadImage } = useImages(view, openRef, open?.course, setProblem)

  const applyMarkup = useCallback((next: Markup) => {
    markupRef.current = next
    setMarkup(next)
    if (view.current) setEditorMarkup(view.current, next)
  }, [])

  const mount = useCallback((element: HTMLDivElement | null) => {
    if (!element) return
    view.current = new EditorView({ parent: element })
    return () => {
      view.current?.destroy()
      view.current = null
    }
  }, [])

  const refresh = useCallback(async () => {
    const list = await api.courses()
    setCourses(list)
    return list
  }, [])

  /** Shows text that came from disk or another device. */
  const takeIn = useCallback((value: string) => {
    if (view.current) replaceText(view.current, value)
    setText(value)
    setLectures(parseLectures(value))
  }, [])

  const showApplied = useCallback((next: Applied[]) => setApplied((old) => (old.join() === next.join() ? old : next)), [])

  /** All at once, so the sidebar never lags behind the note, nor the note behind its place in it. */
  const show = useCallback((target: Open & { note: string }, content: NoteContent) => flushSync(() => {
    const { text } = content
    file.current?.close()
    const mine = new NoteFile(api, target, content, {
      text: () => view.current?.state.doc.toString() ?? null,
      takeIn,
      onState: setSaveState,
      onSaved: () => syncer.current?.soon(),
    })
    file.current = mine
    openRef.current = target
    setOpen({ ...target }) // always new, so the fresh editor is given the other notes' concepts
    setSaveState('saved')
    setLectures(parseLectures(text))
    setText(text)
    const last = lastLine(target)
    view.current?.setState(createState(text, markupRef.current, {
      onEdit: (t) => {
        mine.edit(t)
        setText(t)
        setLectures(parseLectures(t))
      },
      onLine: (at) => {
        setLine(at)
        rememberLine(target, at)
      },
      onApplied: showApplied,
      onVisit: (concept) => events.current.onVisit(concept),
      onShortName: (long, short) => events.current.onShortName(long, short),
      onOtherName: (name) => events.current.onOtherName(name),
      onImages: (files) => void addImages(files),
      onTable: (at) => events.current.onTable(at),
    }))
    if (view.current) showApplied(appliedAt(view.current.state))
    lastOpen.set(target)
    setLine(last)
    events.current.onShown(last)
  }), [takeIn, addImages, showApplied])

  /** Unsaved text must reach the disk before anything replaces the editor. */
  const settle = useCallback(async () => {
    if (file.current?.dirty && !(await file.current.flush())) {
      throw new Error('This note has unsaved changes, so it’s staying open until they can be saved.')
    }
  }, [])

  /** With no note, only a course is open; with neither, there are no courses. */
  const showNoNote = useCallback((target: Open | null) => {
    file.current?.close()
    file.current = null
    openRef.current = target
    setOpen(target)
    setLectures([])
  }, [])

  const openNote = useCallback(async ({ course, note }: Open) => {
    const turn = ++latestOpen.current
    try {
      await settle()
      const content = note === null ? null : await api.readNote(course, note)
      if (turn !== latestOpen.current) return
      if (note === null || !content) showNoNote({ course, note })
      else {
        await settle() // in case of typing while the next note loaded
        show({ course, note }, content)
      }
      setProblem('')
    } catch (e) {
      setProblem((e as Error).message)
      throw e
    }
  }, [settle, show, showNoNote])

  /** Changes a note from the overview or gaps, whether or not it's the open one. */
  async function editNote(note: string, change: (text: string) => string) {
    const { course, note: current } = openRef.current!
    if (note === current && view.current) return rearrange(view.current, change(view.current.state.doc.toString()))
    const { text, version } = await api.readNote(course, note)
    await api.saveNote(course, note, change(text), version)
    syncer.current?.soon()
    await refresh()
  }

  useEffect(() => {
    if (!view.current || !open?.note) return
    const others = courses?.find((c) => c.name === open.course)?.notes.filter((n) => n.name !== open.note) ?? []
    setElsewhere(view.current, others.flatMap((n) => n.concepts.map((c) => ({ ...c, note: n.name }))))
  }, [courses, open])

  const openFirst = useCallback(async (list: CourseSummary[], courseName?: string) => {
    const course = list.find((c) => c.name === courseName) ?? list[0]
    if (course) return openNote({ course: course.name, note: course.notes[0]?.name ?? null })
    showNoNote(null)
  }, [openNote, showNoNote])

  /** Picks up what syncing or another program changed, without disturbing typing. */
  const pickUp = useCallback(async () => {
    const list = await refresh()
    if (!openRef.current) return openFirst(list)
    const { course } = openRef.current
    const current = file.current
    try {
      await current?.pickUp()
    } catch (e) {
      if (file.current !== current) return // you have since moved on from it
      if ((e as { code?: string }).code !== 'missing') throw e
      await openFirst(list, course) // deleted or renamed on another device
    }
  }, [refresh, openFirst])
  const comeBack = useCallback(() => void pickUp().catch((e: Error) => setProblem(e.message)), [pickUp])
  useLeaving(file, comeBack)

  useEffect(() => {
    void (async () => {
      let damaged = ''
      await api.markup().then(applyMarkup, (e: Error) => { damaged = e.message })
      const list = await refresh()
      const last = lastOpen.get()
      const known = list.find((c) => c.name === last?.course)?.notes.some((n) => n.name === last?.note)
      await (known ? openNote(last!) : openFirst(list, last?.course))
      if (damaged) setProblem(damaged)
    })().catch((e: Error) => setProblem(e.message))
  }, [refresh, openNote, openFirst, applyMarkup])

  async function settleConflict(keep: 'mine' | 'theirs') {
    const target = openRef.current
    try {
      const content = await file.current?.settle(keep)
      if (content && target?.note) show({ course: target.course, note: target.note }, content)
    } catch (e) {
      if (e instanceof Error) setProblem(`${e.message} Your text is still here. Try again.`)
    }
  }

  async function saveMarkup(next: Markup) {
    applyMarkup(await api.saveMarkup(next))
    setProblem('')
    await refresh() // concepts in other notes depend on the markers
  }

  return {
    courses, open, text, lectures, line, setLine, applied, saveState, syncStatus, problem, setProblem, markup, view, syncer,
    mount, refresh, settle, openNote, openFirst, editNote, addImages, loadImage, settleConflict, saveMarkup,
  }
}
