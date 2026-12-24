import type { MapConcept } from '../../../core/study/map.ts'
import type { Standing } from '../../../core/study/practice.ts'

/** How practice has gone, in the order they are listed. */
export const STANDINGS: [Standing, string][] = [['missed', 'Missed'], ['some', 'Partly'], ['got', 'Got'], ['new', 'New']]

/** Null when a concept isn't defined, so it can't be practiced. */
export type StandingOf = (concept: MapConcept) => Standing | null

/** A concept's name, colored by how practice went. */
export function ConceptName({ concept, standing, chosen = false, onChoose }: { concept: MapConcept; standing: Standing | null; chosen?: boolean; onChoose: (key: string) => void }) {
  return (
    <button className={`concept ${standing ?? 'undefined'}`} aria-pressed={chosen} onClick={() => onChoose(concept.key)}>
      {concept.name}
    </button>
  )
}
