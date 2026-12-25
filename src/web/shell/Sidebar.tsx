import { useLayoutEffect, useRef, useState } from 'react'
import { type Navigation, STUDY_SCREENS, type StudyScreen } from '../state/useNavigation.ts'
import type { Notebook } from '../state/useNotebook.ts'
import type { Requests } from '../state/useRequests.ts'
import { NoteList } from './NoteList.tsx'

interface Props {
  notebook: Notebook
  nav: Navigation
  requests: Requests
  gapCount: number
  onSettings: () => void
}

/** Courses, their study screens, and the notes and lectures in the open one. */
export function Sidebar({ notebook, nav, requests, gapCount, onSettings }: Props) {
  const { courses, open, openFirst, refresh } = notebook
  const { screen, setScreen, setCameFrom, listShown, setListShown, goWide, search } = nav
  /** The open course, when its list has been put away. */
  const [folded, setFolded] = useState<string | null>(null)
  const shelf = useRef<HTMLDivElement>(null)

  /** Where each course was when one was chosen. */
  const before = useRef<Map<Element, number> | null>(null)
  const shown = open && folded !== open.course ? open.course : null

  // Opening one course closes another. Keep the chosen one in view, and slide them all from where they were.
  useLayoutEffect(() => {
    const course = shelf.current?.querySelector('.course[aria-expanded="true"]')
    course?.parentElement!.scrollIntoView({ block: 'nearest' })
    course?.scrollIntoView({ block: 'nearest' })
    if (before.current && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const timing = { duration: 180, easing: 'ease-out' }
      for (const [row, top] of before.current) {
        const by = top - row.getBoundingClientRect().top
        if (by) row.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], timing)
      }
      shelf.current?.querySelector('.inside')?.animate([{ opacity: 0 }, { opacity: 1 }], timing)
    }
    before.current = null
  }, [shown])
  useLayoutEffect(() => {
    if (listShown) shelf.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [listShown])

  function choose(course: string) {
    before.current = new Map([...shelf.current!.querySelectorAll('.courses > li, .new-course')].map((row) => [row, row.getBoundingClientRect().top]))
    if (course === open?.course) return setFolded(folded === course ? null : course)
    setCameFrom(null)
    if (screen === 'search') setScreen('write')
    void openFirst(courses!, course).then(() => { setFolded(null); return refresh() }).catch(() => {})
  }

  return (
    <nav aria-label="Courses" className="sidebar">
      <p className="brand"><span>Jot It</span></p>
      <button className="to-search" aria-current={screen === 'search' ? 'true' : undefined} onClick={search}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5.5 5.5" /></svg>
        Search
      </button>
      <div className="shelf" ref={shelf}>
        <ul className="courses">
          {courses?.map((course) => {
            const isOpen = course.name === open?.course
            const unfolded = course.name === shown
            return (
              <li key={course.name}>
                <button className="course" aria-expanded={unfolded} aria-current={isOpen && !unfolded ? 'true' : undefined} onClick={() => choose(course.name)}>
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
                  <span>{course.name}</span>
                </button>
                {unfolded && (
                  <div className="inside">
                    {course.notes.length > 0 && (
                      <div className="study" role="group" aria-label={`Study ${course.name}`}>
                        {(Object.keys(STUDY_SCREENS) as StudyScreen[]).map((s) => (
                          <button key={s} aria-current={screen === s ? 'true' : undefined} onClick={() => goWide(s)}>
                            {STUDY_SCREENS[s]} {s === 'gaps' && gapCount > 0 && <span className="count">{gapCount}</span>}
                          </button>
                        ))}
                      </div>
                    )}
                    <NoteList notebook={notebook} nav={nav} course={course} />
                    <button className="add quiet" onClick={() => { setListShown(false); requests.newNote(course.name) }}>Add a note</button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        {courses && <button className="add new-course" onClick={() => { setListShown(false); requests.newCourse() }}>New course</button>}
      </div>
      <button className="to-settings" onClick={() => { setListShown(false); onSettings() }}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="M10.4 5.2L10.6 2.5L13.4 2.5L13.6 5.2L15.7 6.0L17.7 4.3L19.7 6.3L18.0 8.3L18.8 10.4L21.5 10.6L21.5 13.4L18.8 13.6L18.0 15.7L19.7 17.7L17.7 19.7L15.7 18.0L13.6 18.8L13.4 21.5L10.6 21.5L10.4 18.8L8.3 18.0L6.3 19.7L4.3 17.7L6.0 15.7L5.2 13.6L2.5 13.4L2.5 10.6L5.2 10.4L6.0 8.3L4.3 6.3L6.3 4.3L8.3 6.0Z" />
          <circle cx="12" cy="12" r="3.2" />
        </svg>
        Settings
      </button>
    </nav>
  )
}
