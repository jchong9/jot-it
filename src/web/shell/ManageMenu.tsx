import type { Open } from '../state/lastPlace.ts'
import type { Requests } from '../state/useRequests.ts'
import { Menu } from './Menu.tsx'

interface Props { open: Open; /** The open note is what is showing */ withNote: boolean; onArrange?: () => void; requests: Requests }

/** What can be done to the whole note or course that is open. */
export function ManageMenu({ open, withNote, onArrange, requests }: Props) {
  return (
    <Menu className="manage" label="Manage" title={<span>Manage</span>}>
      {open.note && withNote && (
        <div role="group" aria-label={open.note}>
          <p>{open.note}</p>
          {onArrange && <button onClick={onArrange}>Arrange</button>}
          <button onClick={() => requests.renameNote(open.course, open.note!)}>Rename note</button>
          <button className="risky" onClick={() => requests.deleteNote(open.course, open.note!)}>Delete note</button>
        </div>
      )}
      <div role="group" aria-label={open.course}>
        <p>{open.course}</p>
        <button onClick={() => requests.renameCourse(open.course, open.note)}>Rename course</button>
        <button className="risky" onClick={() => requests.deleteCourse(open.course)}>Delete course</button>
      </div>
    </Menu>
  )
}
