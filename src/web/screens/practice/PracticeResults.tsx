import { useEffect, useRef } from 'react'
import { saying } from '../../../core/parse/text.ts'
import { type Card, nextRound } from '../../../core/study/practice.ts'
import { type PracticeProps, type Round, useScope } from './practiceState.ts'

/** How the round went, and what to do next. */
export function PracticeResults(props: PracticeProps & { round: Round; byKey: Map<string, Card>; onStart: (cards: Card[]) => void }) {
  const { round, byKey, results, markup, state, onState, onStart, onOpen } = props
  const { chosen } = useScope(props)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])
  const marks = Object.entries(round.marks)
  const got = marks.filter(([, g]) => g).length
  const missed = marks.flatMap(([key, g]) => (!g && byKey.has(key) ? [byKey.get(key)!] : []))
  const another = nextRound(chosen, results, new Date().toISOString())
  return (
    <div className="page practice-setup">
      <h2 className="score" ref={title} tabIndex={-1}>{marks.length ? `You got ${got} of ${marks.length}` : 'These cards are no longer in your notes'}</h2>
      {missed.length > 0 && (
        <div>
          <h2>Missed</h2>
          <ul className="missed-cards">
            {missed.map((c) => (
              <li key={c.key}>
                <span>{c.kind === 'question' ? saying(c.prompt.split('\n')[0]!, markup) : c.kind === 'term' ? c.name : saying(c.answers[0]!.text.split('\n')[0]!, markup)}</span>
                <button className="source" aria-label={`In notes: ${c.name ?? c.prompt}`} onClick={() => onOpen(c.answers[0]!)}>In notes</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="after">
        {missed.length > 0 && <button className="primary" onClick={() => onStart(missed)}>Practice {missed.length === 1 ? 'the one' : `the ${missed.length}`} you missed</button>}
        {another.length > 0 && <button className={missed.length ? '' : 'primary'} onClick={() => onStart(another)}>Next round</button>}
        <button onClick={() => onState({ ...state, round: null })}>Change what you practice</button>
      </div>
    </div>
  )
}
