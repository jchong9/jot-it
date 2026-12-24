import { lazy, type ReactNode, Suspense, useState } from 'react'
import { fillGap, makeKeyPoint } from '../../core/edit/edits.ts'
import type { PlacedConcept } from '../../core/parse/concepts.ts'
import type { CourseData } from '../state/useCourseData.ts'
import { isStudyScreen, type Navigation, type StudyScreen } from '../state/useNavigation.ts'
import type { Notebook } from '../state/useNotebook.ts'
import type { Requests } from '../state/useRequests.ts'
import { GapsView } from './GapsView.tsx'
import type { MapState } from './map/MapView.tsx'
import type { PracticeState } from './practice/practiceState.ts'

const emptyMap = (course: string): MapState => ({ course, chosen: null, lecture: '', relation: null })
// Loaded when first opened.
const OverviewView = lazy(() => import('./OverviewView.tsx'))
const MapView = lazy(() => import('./map/MapView.tsx'))
const PracticeView = lazy(() => import('./practice/PracticeView.tsx'))

interface Props {
  notebook: Notebook
  nav: Navigation
  requests: Requests
  data: CourseData
  onVisit: (concept: PlacedConcept) => void
}

/** The screens that cover a whole course. Stays on the page, so each keeps its place while you visit a note. */
export function StudyScreens({ notebook, nav, requests, data, onVisit }: Props) {
  const { open, markup, setProblem, editNote, loadImage } = notebook
  const { screen, openFrom, goWide, switchTo } = nav
  const { giveName, giveShortName, askWhichConcept, askOtherName } = requests
  const { concepts, overview, map, deck } = data
  const [mapState, setMapState] = useState<MapState>(emptyMap(''))
  const [practice, setPractice] = useState<PracticeState>({ course: '', scope: '', round: null })
  if (!open?.note || !isStudyScreen(screen)) return null

  const draw: Record<StudyScreen, () => ReactNode> = {
    overview: () => overview && (
      <OverviewView
        key={open.course} course={open.course} overview={overview} gaps={data.gaps} markup={markup} concepts={concepts}
        onVisit={onVisit} loadImage={loadImage} onOpen={(place) => openFrom('overview', place)}
        onKey={(p) => void editNote(p.note, (t) => makeKeyPoint(t, p.line, p.raw, markup)).catch((e: Error) => setProblem(e.message))}
        onGaps={() => goWide('gaps')}
      />
    ),
    map: () => map && (
      <MapView
        key={open.course} map={map} progress={data.progress} markup={markup} concepts={concepts} loadImage={loadImage}
        state={mapState.course === open.course ? mapState : emptyMap(open.course)} onState={setMapState}
        onOpen={(place) => openFrom('map', place)}
        onDefine={(c, value) => {
          const { note, line } = c.mentions[0]!
          return editNote(note, (t) => fillGap(t, { id: `undefined:${c.key}`, rule: 'undefined', note, line, text: c.name, hint: false, concept: c.name }, value, markup))
        }}
        onShortName={giveName}
        onOtherName={(c) => (c.meanings.length ? askOtherName(c.key) : askWhichConcept(c.name))}
        onPractice={(key) => { setPractice({ course: open.course, scope: `concept:${key}`, round: null }); goWide('practice') }}
        onWrite={() => switchTo('write')}
      />
    ),
    practice: () => map && deck && (
      <PracticeView
        key={open.course} deck={deck} map={map} results={data.results} markup={markup} choices={data.choices} onChoices={data.setChoices}
        state={practice.course === open.course ? practice : { course: open.course, scope: '', round: null }} onState={setPractice} onMark={data.record}
        concepts={concepts} onVisit={onVisit} loadImage={loadImage} onOpen={(place) => openFrom('practice', place)}
        onGaps={() => goWide('gaps')} onWrite={() => switchTo('write')}
      />
    ),
    gaps: () => (
      <GapsView
        key={open.course} notes={data.courseNotes} gaps={data.gaps} dismissed={data.dismissed} hints={data.hints}
        onHints={data.showHints}
        onFix={(gap) => openFrom('gaps', gap)}
        onFill={(gap, value) => editNote(gap.note, (t) => fillGap(t, gap, value, markup))}
        onShortName={(gap) => giveShortName(gap.long!, gap.concept!)}
        onOtherName={concepts.size ? (gap) => askWhichConcept(gap.concept!) : undefined}
        onDismiss={(gap) => void data.setDismissed(gap, true)}
        onRestore={(gap) => void data.setDismissed(gap, false)}
      />
    ),
  }
  return <Suspense key={screen} fallback={null}>{draw[screen]()}</Suspense>
}
