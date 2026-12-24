import { useMemo } from 'react'
import type { Card } from '../../../core/study/practice.ts'
import ReadView from '../../reading/ReadView.tsx'
import type { PracticeProps } from './practiceState.ts'
import { PracticeCard } from './PracticeCard.tsx'
import { PracticeResults } from './PracticeResults.tsx'
import { PracticeSetup } from './PracticeSetup.tsx'

export default function PracticeView(props: PracticeProps) {
  const { deck, state, onState, markup, concepts, onVisit, loadImage } = props
  const { round } = state
  const byKey = useMemo(() => new Map(deck.cards.map((c) => [c.key, c])), [deck])
  const start = (list: Card[]) => onState({ ...state, round: { keys: list.map((c) => c.key), at: 0, shown: false, marks: {}, done: false } })
  const snippet = (text: string) => <ReadView snippet text={text} markup={markup} concepts={concepts} onVisit={onVisit} loadImage={loadImage} />

  if (!round) return <PracticeSetup {...props} onStart={start} />
  // A card whose question was reworded or removed since is no longer part of the round.
  const keys = round.keys.filter((k) => byKey.has(k))
  const at = round.keys.slice(0, round.at).filter((k) => byKey.has(k)).length
  if (round.done || at >= keys.length) return <PracticeResults {...props} round={round} byKey={byKey} onStart={start} />
  return <PracticeCard {...props} round={{ ...round, keys, at }} card={byKey.get(keys[at]!)!} snippet={snippet} />
}
