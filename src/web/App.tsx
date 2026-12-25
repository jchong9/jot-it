import { undo } from '@codemirror/commands'
import { lazy, Suspense, useCallback, useRef, useState } from 'react'
import { moveUnit } from '../core/edit/arrange.ts'
import type { PlacedConcept } from '../core/parse/concepts.ts'
import { isBlank, type Table } from '../core/parse/tables.ts'
import { Dialog } from './dialogs/Dialog.tsx'
import { InsertDialog } from './dialogs/InsertDialog.tsx'
import { MarkupDialog } from './dialogs/MarkupDialog.tsx'
import { SettingsDialog } from './dialogs/SettingsDialog.tsx'
import { SyncDialog } from './dialogs/SyncDialog.tsx'
import { TableDialog } from './dialogs/TableDialog.tsx'
import { TrashDialog } from './dialogs/TrashDialog.tsx'
import { rearrange } from './editor/changes.ts'
import { closeTable, openTable, updateTable } from './editor/tables.ts'
import { ArrangeView } from './screens/ArrangeView.tsx'
import { SearchView } from './screens/SearchView.tsx'
import { StudyScreens } from './screens/StudyScreens.tsx'
import { FirstCourse } from './shell/FirstCourse.tsx'
import { NoteHeader } from './shell/NoteHeader.tsx'
import { Notices } from './shell/Notices.tsx'
import { Sidebar } from './shell/Sidebar.tsx'
import { SYNC_TEXT } from './shell/statusText.ts'
import { Toasts } from './shell/Toasts.tsx'
import { WriteTools } from './shell/WriteTools.tsx'
import { useCourseData, useLibrary } from './state/useCourseData.ts'
import { useNavigation } from './state/useNavigation.ts'
import { type NotebookEvents, useNotebook } from './state/useNotebook.ts'
import { useRequests } from './state/useRequests.ts'
import { useTrash } from './state/useTrash.ts'
import { useVisibleHeight } from './state/useVisibleHeight.ts'

const ReadView = lazy(() => import('./reading/ReadView.tsx'))

type Panel = 'settings' | 'trash' | 'sync' | 'markup' | 'insert'

export function App() {
  const events = useRef<NotebookEvents>(null!) // filled in below, before anything can happen
  const notebook = useNotebook(events)
  const { courses, open, text, markup, view, syncer, syncStatus, problem, loadImage } = notebook
  const nav = useNavigation(notebook)
  const { screen, reading, cameFrom, moves, setMoves, listShown, setListShown, openFrom, goBack, followReading } = nav
  const trash = useTrash(notebook)
  const requests = useRequests(notebook, trash.setJustDeleted)

  const [query, setQuery] = useState('')
  const [table, setTable] = useState<Table | null>(null)
  const [panel, setPanel] = useState<Panel | null>(null)
  /** Only closes that one: another may have opened from it. */
  const closePanel = (name: Panel) => setPanel((shown) => (shown === name ? null : shown))

  const data = useCourseData(notebook, screen)
  const library = useLibrary(notebook, screen)
  useVisibleHeight(view)

  events.current = {
    onShown: nav.arrived,
    onVisit: nav.visit,
    onShortName: requests.giveShortName,
    onOtherName: requests.askWhichConcept,
    onTable: (at) => { if (view.current) setTable(openTable(view.current, at)) },
  }
  const visitConcept = useCallback((concept: PlacedConcept) => events.current.onVisit(concept), [])

  /** With the list ready, so it doesn't open empty and then grow. */
  const openTrash = () => void trash.load().then(() => setPanel('trash'), (e: Error) => { setPanel(null); notebook.setProblem(e.message) })

  /** Can be open on the start page too, and stay open while restoring leads away from it. */
  const dialogs = (
    <>
      {panel === 'sync' && (
        <SyncDialog
          status={syncStatus}
          onConnect={(repo, token) => syncer.current!.connect(repo, token)}
          onSync={() => void syncer.current?.run()}
          onDisconnect={() => syncer.current?.disconnect()}
          onClose={() => closePanel('sync')}
        />
      )}
      {panel === 'trash' && trash.found && (
        <TrashDialog
          trash={trash.found} synced={syncStatus.state !== 'off'}
          onRestore={trash.restore} onDelete={trash.deleteForever} onReload={trash.load} onClose={() => closePanel('trash')}
        />
      )}
    </>
  )

  if (courses?.length === 0) {
    return (
      <>
        <>
          <FirstCourse onCreate={requests.createCourse} onSync={() => setPanel('sync')} trash={trash} onTrash={openTrash} />
          <Toasts trash={trash}>{problem && <p className="toast" role="alert">{problem}</p>}</Toasts>
        </>
        {dialogs}
      </>
    )
  }

  return (
    <>
      <div className={`app${listShown ? ' list-shown' : ''}`}>
        {listShown && <button className="backdrop" aria-label="Close menu" onClick={() => setListShown(false)} />}
        <Sidebar notebook={notebook} nav={nav} requests={requests} gapCount={data.gapCount} onSettings={() => setPanel('settings')} />

        <main>
          <NoteHeader notebook={notebook} nav={nav} requests={requests} />
          <Notices notebook={notebook} onSync={() => setPanel('sync')} />
          {cameFrom && open?.note && screen !== 'search' && moves === null && <button className="back" onClick={goBack}>Back to {cameFrom}</button>}
          {/* Always on the page, so the editor keeps its cursor and undo history. */}
          <div className="writing" hidden={!open?.note || screen !== 'write' || moves !== null}>
            <WriteTools notebook={notebook} onNewLecture={nav.newLecture} onInsert={() => setPanel('insert')} />
            <div className="editor" ref={notebook.mount} />
          </div>
          {open?.note && moves !== null && (
            <ArrangeView
              text={text} markup={markup} canUndo={moves > 0}
              onMove={(index, target) => {
                const result = moveUnit(view.current!.state.doc.toString(), index, target)
                rearrange(view.current!, result.text)
                setMoves(moves + 1)
                return result.index
              }}
              onUndo={() => { if (view.current && undo(view.current)) setMoves(moves - 1) }}
              onDone={() => setMoves(null)}
            />
          )}
          {open?.note && reading && (
            <article className="reading" key={`${open.course}/${open.note}`} onScroll={(e) => followReading(e.currentTarget)}>
              <Suspense fallback={null}>
                <ReadView text={text} markup={markup} concepts={data.concepts} onVisit={visitConcept} loadImage={loadImage} />
              </Suspense>
            </article>
          )}
          <StudyScreens notebook={notebook} nav={nav} requests={requests} data={data} onVisit={visitConcept} />
          {screen === 'search' && (
            <SearchView
              library={library} markup={markup} query={query} onQuery={setQuery}
              onOpen={(course, found) => openFrom('search', found, course)} onClose={nav.leaveWide}
            />
          )}
          {open && !open.note && screen !== 'search' && (
            <div className="empty">
              <p>{open.course} has no notes yet.</p>
              <button className="primary" onClick={() => requests.newNote(open.course)}>Add a note</button>
            </div>
          )}
        </main>
        <Toasts trash={trash} />

        {panel === 'settings' && (
          <SettingsDialog
            sync={syncStatus.state === 'off' ? '' : `${SYNC_TEXT[syncStatus.state]} with ${syncStatus.repo}`}
            onSync={() => setPanel('sync')} onMarkup={() => setPanel('markup')} onTrash={openTrash} onClose={() => closePanel('settings')}
          />
        )}
        {panel === 'markup' && (
          <MarkupDialog markup={markup} onSave={notebook.saveMarkup} onClose={() => { closePanel('markup'); view.current?.focus() }} />
        )}
        {panel === 'insert' && (
          <InsertDialog
            tools={() => view.current && { view: view.current, markup, editTable: setTable, addImages: (files) => void notebook.addImages(files) }}
            onClose={() => closePanel('insert')}
          />
        )}
        {table && (
          <TableDialog
            table={table}
            onChange={(next) => {
              const result = view.current && updateTable(view.current, next)
              return result === 'written' ? null : result
            }}
            onDone={(last) => {
              setTable(null)
              if (!view.current) return
              closeTable(view.current, isBlank(last))
              // On a phone this would bring the keyboard straight back.
              if (matchMedia('(hover: hover)').matches) view.current.focus()
            }}
            onDelete={() => {
              setTable(null)
              if (view.current) closeTable(view.current, true)
            }}
          />
        )}
        {requests.dialog && <Dialog key={requests.dialog.title} request={requests.dialog} onClose={() => requests.setDialog(null)} />}
      </div>
      {dialogs}
    </>
  )
}
