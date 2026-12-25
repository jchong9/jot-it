import { useLayoutEffect, useRef, useState } from 'react'
import { type Navigation, STUDY_SCREENS, type StudyScreen } from '../state/useNavigation.ts'
import type { Notebook } from '../state/useNotebook.ts'
import type { Requests } from '../state/useRequests.ts'
import { Icon } from './Icon.tsx'
import { NoteList } from './NoteList.tsx'
import { useSlide } from './useSlide.ts'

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
  const shown = open && folded !== open.course ? open.course : null
  const shelf = useRef<HTMLDivElement>(null)
  const beforeSliding = useSlide(shelf, shown)
  useLayoutEffect(() => {
    if (listShown) shelf.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [listShown])

  function choose(course: string) {
    beforeSliding()
    if (course === open?.course) return setFolded(folded === course ? null : course)
    setCameFrom(null)
    if (screen === 'search') setScreen('write')
    void openFirst(courses!, course).then(() => { setFolded(null); return refresh() }).catch(() => {})
  }

  return (
    <nav aria-label="Courses" className="sidebar">
      <p className="brand"><span>Jot It</span></p>
      <button className="to-search" aria-current={screen === 'search' ? 'true' : undefined} onClick={search}>
        <Icon name="search" />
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
                  <Icon name="open" />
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
        <Icon name="settings" />
        Settings
      </button>
    </nav>
  )
}
