import { type Navigation, TITLES } from '../state/useNavigation.ts'
import type { Notebook } from '../state/useNotebook.ts'
import type { Requests } from '../state/useRequests.ts'
import { ManageMenu } from './ManageMenu.tsx'
import { Menu } from './Menu.tsx'
import { NoteList } from './NoteList.tsx'
import { SAVE_TEXT, SYNC_TEXT } from './statusText.ts'

interface Props { notebook: Notebook; nav: Navigation; requests: Requests }

/** What is open, whether it is saved, and switching between writing and reading. */
export function NoteHeader({ notebook, nav, requests }: Props) {
  const { courses, open, saveState, syncStatus } = notebook
  const { screen, reading, wholeCourse, listShown, setListShown, moves, switchTo, current, arrange, leaveWide, wideFrom } = nav
  const course = courses?.find((c) => c.name === open?.course)
  const searching = screen === 'search'
  /** On a phone, the title is also how you change lectures. */
  const switcher = !!open?.note && !wholeCourse && moves === null && !!course
  return (
    <header className={wholeCourse ? 'whole' : ''}>
      <button className="list-toggle" aria-expanded={listShown} aria-label="Menu" onClick={() => setListShown(!listShown)}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      </button>
      {switcher && (
        <Menu
          className="switcher" label="Change lecture" onOpen={() => document.querySelector('.switcher [aria-current]')?.scrollIntoView({ block: 'center' })}
          title={<><span className="in-course">{open.course}</span><strong>{current ? `${current.number} ${current.title}` : open.note}</strong></>}
        >
          <NoteList notebook={notebook} nav={nav} course={course} />
        </Menu>
      )}
      {(searching || (wholeCourse && open?.note)) && (
        <button className="back" aria-label={`Back to ${wideFrom}`} onClick={leaveWide}>{searching ? 'Back to ' : <span className="back-to">Back to </span>}{wideFrom}</button>
      )}
      <h1 className={searching ? 'visually-hidden' : switcher ? 'switched' : ''}>
        {open?.note && !searching && <span className="in-course">{open.course}</span>}
        {((open?.note || searching) && TITLES[screen]) || (open ? (open.note ?? open.course) : '')}
      </h1>
      {open?.note && !(searching && ['saved', 'saving'].includes(saveState)) && <span className={`status ${saveState}`} role="status">{saveState === 'saved' ? SYNC_TEXT[syncStatus.state] : SAVE_TEXT[saveState]}</span>}
      {open?.note && !wholeCourse && moves === null && (
        <div className="modes" role="group" aria-label="This note">
          <button aria-pressed={screen === 'write'} onClick={() => switchTo('write')}>Write</button>
          <button aria-pressed={reading} onClick={() => switchTo('read')}>Read</button>
        </div>
      )}
      {open && !searching && <ManageMenu open={open} withNote={!wholeCourse} onArrange={moves === null ? arrange : undefined} requests={requests} />}
    </header>
  )
}
