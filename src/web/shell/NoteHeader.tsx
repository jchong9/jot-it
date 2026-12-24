import { type Navigation, TITLES } from '../state/useNavigation.ts'
import type { Notebook } from '../state/useNotebook.ts'
import type { Requests } from '../state/useRequests.ts'
import { ManageMenu } from './ManageMenu.tsx'
import { SAVE_TEXT, SYNC_TEXT } from './statusText.ts'

interface Props { notebook: Notebook; nav: Navigation; requests: Requests }

/** What is open, whether it is saved, and switching between writing and reading. */
export function NoteHeader({ notebook: { open, saveState, syncStatus }, nav, requests }: Props) {
  const { screen, reading, wholeCourse, listShown, setListShown, moves, switchTo } = nav
  return (
    <header className={wholeCourse ? 'whole' : ''}>
      <button className="list-toggle" aria-expanded={listShown} onClick={() => setListShown(!listShown)}>Menu</button>
      <h1>
        {open?.note && screen !== 'search' && <span className="in-course">{open.course}</span>}
        {((open?.note || screen === 'search') && TITLES[screen]) || (open ? (open.note ?? open.course) : '')}
      </h1>
      {open?.note && <span className={`status ${saveState}`} role="status">{saveState === 'saved' ? SYNC_TEXT[syncStatus.state] : SAVE_TEXT[saveState]}</span>}
      {open?.note && moves === null && (
        <div className="modes" role="group" aria-label="This note">
          <button aria-pressed={screen === 'write'} onClick={() => switchTo('write')}>Write</button>
          <button aria-pressed={reading} onClick={() => switchTo('read')}>Read</button>
        </div>
      )}
      {open && screen !== 'search' && <ManageMenu open={open} withNote={!wholeCourse} requests={requests} />}
    </header>
  )
}
