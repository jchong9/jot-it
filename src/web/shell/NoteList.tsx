import type { Navigation } from '../state/useNavigation.ts'
import type { Notebook } from '../state/useNotebook.ts'

interface Props { notebook: Notebook; nav: Navigation; course: NonNullable<Notebook['courses']>[number] }

/** A course's notes and their lectures, and adding a lecture to the open one. */
export function NoteList({ notebook: { open, lectures, openNote, refresh }, nav, course }: Props) {
  const { setScreen, wholeCourse, setCameFrom, current, setListShown, jumpTo, newLecture } = nav
  return (
    <ul className="notes">
      {course.notes.map((note) => {
        const active = course.name === open?.course && note.name === open.note
        const items = active ? lectures : note.lectures
        return (
          <li key={note.name}>
            <button
              className="note" aria-current={active && !current && !wholeCourse ? 'true' : undefined}
              onClick={() => {
                setListShown(false)
                if (active) return jumpTo(1)
                void openNote({ course: course.name, note: note.name })
                  .then(() => { if (wholeCourse) setScreen('write'); setCameFrom(null); return refresh() }).catch(() => {})
              }}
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
            {active && lectures.length > 0 && <button className="add new-lecture" onClick={newLecture}>New lecture</button>}
          </li>
        )
      })}
    </ul>
  )
}
