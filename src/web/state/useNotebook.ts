import { EditorView } from '@codemirror/view'
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { PlacedConcept } from '../../core/parse/concepts.ts'
import { type Lecture, parseLectures } from '../../core/parse/lectures.ts'
import { DEFAULT_MARKUP, type Markup } from '../../core/parse/markup.ts'
import type { Bytes } from '../../core/sync/files.ts'
import { mergeNotes } from '../../core/sync/merge.ts'
import { api, type CourseSummary } from '../data/api.ts'
import { ConflictError, Saver, type SaveState } from '../data/saver.ts'
import { Syncer, type SyncStatus } from '../data/syncer.ts'
import { setElsewhere, setMarkup as setEditorMarkup } from '../editor/analysis.ts'
import { type Applied, appliedAt } from '../editor/applied.ts'
import { rearrange, replaceText } from '../editor/changes.ts'
import { insertBlock } from '../editor/commands.ts'
import { createState } from '../editor/createState.ts'
import { prepareImage } from '../editor/images.ts'
import { lastLine, lastOpen, type Open, rememberLine } from './lastPlace.ts'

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

/** The courses, the note being edited, and keeping both saved and synced. */
export function useNotebook(events: RefObject<NotebookEvents>) {
  const [courses, setCourses] = useState<CourseSummary[] | null>(null)
  const [open, setOpen] = useState<Open | null>(null)
  const [text, setText] = useState('')
  const [lectures, setLectures] = useState<Lecture[]>([])
  const [line, setLine] = useState(1)
  /** What the tools have already done where the cursor is. */
  const [applied, setApplied] = useState<Applied[]>([])
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({ state: 'off' })
  const [problem, setProblem] = useState('')
  const [markup, setMarkup] = useState<Markup>(DEFAULT_MARKUP)
  const view = useRef<EditorView | null>(null)
  /** The same as `markup`, for work that outlives a render. */
  const markupRef = useRef<Markup>(DEFAULT_MARKUP)
  const saver = useRef<Saver | null>(null)
  const openRef = useRef<Open | null>(null)
  const latestOpen = useRef(0)
  /** The open note as it last was on disk: the starting point when combining changes. */
  const onDisk = useRef('')
  const syncer = useRef<Syncer | null>(null)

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

  /** Saves pictures with the course and puts them in the note. */
  const addImages = useCallback(async (files: File[]) => {
    const target = openRef.current
    try {
      for (const file of files) {
        const { name, data } = await prepareImage(file)
        await api.writeFile(`${target!.course}/images/${name}`, data, null)
        if (openRef.current === target && view.current) insertBlock(view.current, `![describe this](images/${name})`, 'describe this')
      }
    } catch (e) {
      setProblem((e as Error).message)
    }
  }, [])

  const showApplied = useCallback((next: Applied[]) => setApplied((old) => (old.join() === next.join() ? old : next)), [])

  /** All at once, so the sidebar never lags behind the note, nor the note behind its place in it. */
  const show = useCallback((target: Open, text: string, version: string) => flushSync(() => {
    saver.current?.dispose()
    const mine = new Saver(
      version,
      async (t, v) => {
        try {
          const next = await api.saveNote(target.course, target.note!, t, v)
          onDisk.current = t
          syncer.current?.soon()
          return next
        } catch (e) {
          if (!(e instanceof ConflictError) || saver.current !== mine || !view.current) throw e
          // Changed elsewhere while typing. If the edits don't overlap, combine them and carry on.
          const merged = mergeNotes(onDisk.current, view.current.state.doc.toString(), e.current.text)
          if (!merged.clean) throw e
          onDisk.current = e.current.text
          takeIn(merged.text)
          mine.edit(merged.text)
          return e.current.version
        }
      },
      (state) => { if (saver.current === mine) setSaveState(state) },
    )
    saver.current = mine
    openRef.current = target
    setOpen({ ...target }) // always new, so the fresh editor is given the other notes' concepts
    setSaveState('saved')
    setLectures(parseLectures(text))
    setText(text)
    onDisk.current = text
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
    if (saver.current?.dirty && !(await saver.current.flush())) {
      throw new Error('This note has unsaved changes, so it’s staying open until they can be saved.')
    }
  }, [])

  const openNote = useCallback(async (target: Open) => {
    const turn = ++latestOpen.current
    try {
      await settle()
      if (target.note === null) {
        if (turn !== latestOpen.current) return
        saver.current?.dispose()
        saver.current = null
        openRef.current = target
        setOpen(target)
        setLectures([])
      } else {
        const { text, version } = await api.readNote(target.course, target.note)
        if (turn !== latestOpen.current) return
        await settle() // in case of typing while the next note loaded
        show(target, text, version)
      }
      setProblem('')
    } catch (e) {
      setProblem((e as Error).message)
      throw e
    }
  }, [settle, show])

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
    saver.current?.dispose()
    saver.current = null
    openRef.current = null
    setOpen(null)
  }, [openNote])

  /** Picks up what syncing or another program changed, without disturbing typing. */
  const pickUp = useCallback(async () => {
    const list = await refresh()
    const target = openRef.current
    const current = saver.current
    if (!target) return openFirst(list)
    if (!target.note || !current || current.dirty) return
    try {
      const { text, version } = await api.readNote(target.course, target.note)
      if (saver.current !== current || current.dirty || version === current.version) return
      onDisk.current = text
      takeIn(text)
      current.resolved(version)
    } catch (e) {
      if ((e as { code?: string }).code !== 'missing') throw e
      await openFirst(list, target.course) // deleted or renamed on another device
    }
  }, [refresh, openFirst, takeIn])

  useEffect(() => {
    const mine = new Syncer({
      before: async () => { if (saver.current?.dirty) await saver.current.flush() },
      after: async ({ changed, conflicts }) => {
        if (changed.includes('markup.json')) applyMarkup(await api.markup())
        if (changed.length) await pickUp()
        if (conflicts.length) {
          setProblem(`Some lines were changed on two devices in ${conflicts.map((c) => c.replace(/\.md$/, '')).join(', ')}. Both versions are in the note, marked as unfinished.`)
        }
      },
      unfinished: () => markupRef.current.unfinished[0],
      onStatus: setSyncStatus,
    })
    syncer.current = mine
    mine.soon(300)
    const now = () => { if (!document.hidden) void mine.run() }
    const hidden = () => { if (document.hidden) void mine.run() }
    const timer = setInterval(now, 30_000)
    addEventListener('online', now)
    addEventListener('focus', now)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      clearInterval(timer)
      removeEventListener('online', now)
      removeEventListener('focus', now)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [pickUp, applyMarkup])

  const courseName = open?.course
  const loadImage = useCallback(async (name: string) =>
    new Blob([(await api.readFile(`${courseName}/images/${name}`)) as Bytes]), [courseName])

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

  useEffect(() => {
    const leaving = (e: BeforeUnloadEvent) => {
      if (!saver.current?.dirty) return
      void saver.current.flush()
      e.preventDefault()
    }
    const hidden = () => { if (document.hidden && saver.current?.dirty) void saver.current.flush() }
    const returned = async () => {
      await pickUp().catch((e: Error) => setProblem(e.message))
    }
    addEventListener('beforeunload', leaving)
    addEventListener('focus', returned)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      removeEventListener('beforeunload', leaving)
      removeEventListener('focus', returned)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [pickUp])

  async function settleConflict(keep: 'mine' | 'theirs') {
    const target = openRef.current
    const current = saver.current
    if (!target?.note || !current?.conflict || !view.current) return
    const mine = view.current.state.doc.toString()
    const theirs = current.conflict
    try {
      // Both texts pass through the saved versions, so neither choice destroys the other.
      let version = await api.saveNote(target.course, target.note, mine, theirs.version, true)
      if (keep === 'theirs') version = await api.saveNote(target.course, target.note, theirs.text, version, true)
      if (keep === 'theirs') return show(target, theirs.text, version)
      current.resolved(version)
      const typedSince = view.current.state.doc.toString()
      if (typedSince !== mine) current.edit(typedSince)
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
