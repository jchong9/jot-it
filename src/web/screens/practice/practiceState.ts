import { useMemo } from 'react'
import type { PlacedConcept } from '../../../core/parse/concepts.ts'
import type { Markup } from '../../../core/parse/markup.ts'
import type { Place } from '../../../core/parse/text.ts'
import type { CourseMap } from '../../../core/study/map.ts'
import { type Card, type Deck, inScope } from '../../../core/study/practice.ts'
import type { Results } from '../../../core/sync/results.ts'
import type { PracticeChoices } from '../../state/practiceChoices.ts'

export interface Round {
  /** The cards, by key, so fixing an answer in your notes keeps your place. */
  keys: string[]
  at: number
  shown: boolean
  marks: Record<string, boolean>
  done: boolean
}
/** Kept while you visit a note. */
export interface PracticeState { course: string; scope: string; round: Round | null }

export interface PracticeProps {
  deck: Deck
  map: CourseMap
  results: Results
  markup: Markup
  choices: PracticeChoices
  onChoices: (choices: PracticeChoices) => void
  state: PracticeState
  onState: (state: PracticeState) => void
  onMark: (card: Card, got: boolean) => void
  concepts: Map<string, PlacedConcept>
  onVisit: (concept: PlacedConcept) => void
  loadImage: (name: string) => Promise<Blob>
  onOpen: (place: Place) => void
  onGaps: () => void
  onWrite: () => void
}

/** The cards within what you chose to practice. */
export function useScope({ deck, map, state, choices }: PracticeProps) {
  const lectures = useMemo(() => [...new Map(deck.cards.flatMap((c) => c.answers.map((a) => [a.lecture.id, a.lecture.name] as const)))], [deck])
  const terms = useMemo(() => map.concepts.filter((c) => c.meanings.length).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })), [map])
  const known = lectures.some(([id]) => `lecture:${id}` === state.scope) || terms.some((c) => `concept:${c.key}` === state.scope)
  const scope = known ? state.scope : ''
  const within = useMemo(() => inScope(deck.cards, scope, map), [deck, scope, map])
  return { lectures, terms, scope, within, chosen: within.filter((c) => choices.kinds.includes(c.kind)) }
}
