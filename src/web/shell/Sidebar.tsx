import { type Navigation, STUDY_SCREENS, type StudyScreen } from '../state/useNavigation.ts'
import type { Notebook } from '../state/useNotebook.ts'
import type { Requests } from '../state/useRequests.ts'

interface Props {
  notebook: Notebook
  nav: Navigation
  requests: Requests
  gapCount: number
  onSettings: () => void
}

/** Courses, their study screens, and the notes and lectures in the open one. */
export function Sidebar({ notebook: { courses, open, lectures, openNote, openFirst, refresh }, nav, requests, gapCount, onSettings }: Props) {
  const { screen, setScreen, wholeCourse, setCameFrom, current, setListShown, jumpTo, goWide } = nav
  return (
    <nav aria-label="Courses" className="sidebar">
      <p className="brand"><span>Jot It</span></p>
      <button className="to-search" aria-current={screen === 'search' ? 'true' : undefined} onClick={() => goWide('search')}>Search</button>
      <div className="shelf">
        <ul className="courses">
          {courses?.map((course) => {
            const isOpen = course.name === open?.course
            return (
              <li key={course.name}>
                <button
                  className="course" aria-expanded={isOpen}
                  onClick={() => {
                    if (isOpen) return
                    setCameFrom(null)
                    if (screen === 'search') setScreen('write')
                    void openFirst(courses, course.name).then(refresh).catch(() => {})
                  }}
                >
                  {course.name}
                </button>
                {isOpen && (
                  <>
                    {course.notes.length > 0 && (
                      <div className="study" role="group" aria-label={`Study ${course.name}`}>
                        {(Object.keys(STUDY_SCREENS) as StudyScreen[]).map((s) => (
                          <button key={s} aria-current={screen === s ? 'true' : undefined} onClick={() => goWide(s)}>
                            {STUDY_SCREENS[s]} {s === 'gaps' && gapCount > 0 && <span className="count">{gapCount}</span>}
                          </button>
                        ))}
                      </div>
                    )}
                    <ul className="notes">
                      {course.notes.map((note) => {
                        const active = note.name === open.note
                        const items = active ? lectures : note.lectures
                        return (
                          <li key={note.name}>
                            <button
                              className="note" aria-current={active && !current && !wholeCourse ? 'true' : undefined}
                              onClick={() => active
                                ? (setListShown(false), jumpTo(1))
                                : void openNote({ course: course.name, note: note.name }).then(() => { if (wholeCourse) setScreen('write'); setCameFrom(null); return refresh() }).catch(() => {})}
                            >
                              {note.name}
                            </button>
                            {items.length > 0 && (
                              <ul className="lectures">
                                {items.map((l) => (
                                  <li key={l.line}>
                                    <button
                                      className="lecture" title={l.date ?? undefined}
                                      aria-current={active && l === current && !wholeCourse ? 'true' : undefined}
                                      onClick={() => {
                                        const go = () => jumpTo(l.line)
                                        setListShown(false)
                                        if (active) return go()
                                        void openNote({ course: course.name, note: note.name })
                                          .then(() => { go(); return refresh() }).catch(() => {})
                                      }}
                                    >
                                      <span className="number">{l.number}</span>
                                      <span>{l.title}</span>
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                    <button className="quiet" onClick={() => requests.newNote(course.name)}>Add a note</button>
                  </>
                )}
              </li>
            )
          })}
        </ul>
        {courses && <button className="new-course" onClick={requests.newCourse}>New course</button>}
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
