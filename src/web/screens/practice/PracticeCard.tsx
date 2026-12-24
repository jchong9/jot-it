import { type MouseEvent, type ReactNode, useEffect, useRef } from 'react'
import type { Card } from '../../../core/study/practice.ts'
import type { PracticeProps, Round } from './practiceState.ts'

/** A double tap must not also press what appears in the same place. */
const once = (action: () => void) => (e: MouseEvent) => { if (e.detail < 2) action() }

const ASK = (card: Card, reversed: boolean) =>
  card.kind === 'question' ? 'Question' : card.kind === 'blank' ? 'Fill in the blank' : reversed ? 'Which term is this?' : 'What does this mean?'

/** One card, and saying whether you knew it. */
export function PracticeCard({ round, card, choices, state, onState, onMark, onOpen, snippet }: PracticeProps & { round: Round; card: Card; snippet: (text: string) => ReactNode }) {
  const go = (change: Partial<Round>) => onState({ ...state, round: { ...round, ...change } })
  const reveal = useRef<HTMLButtonElement>(null)
  const answer = useRef<HTMLDivElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const reversed = choices.reversed && card.kind === 'term'
  useEffect(() => {
    if (round.shown) {
      answer.current?.focus({ preventScroll: true })
      answer.current?.scrollIntoView({ block: 'nearest' })
    } else {
      page.current?.scrollTo(0, 0)
      reveal.current?.focus({ preventScroll: true })
    }
  }, [card.key, round.shown])
  const mark = (got: boolean) => once(() => {
    onMark(card, got)
    go({ marks: { ...round.marks, [card.key]: got }, at: round.at + 1, shown: false })
  })
  const before = round.marks[card.key]
  const lectures = [...new Set(card.answers.map((a) => a.lecture.name))]
  const term = card.name !== null && <p className="term"><span className="hl-definition">{card.name}</span></p>
  return (
    <div className="practice">
      <div className="round-top">
        <p role="status">Card {round.at + 1} of {round.keys.length}</p>
        {round.at > 0 && <button onClick={() => go({ at: round.at - 1, shown: true })}>Previous</button>}
        <button onClick={() => (Object.keys(round.marks).length ? go({ done: true }) : onState({ ...state, round: null }))}>End round</button>
      </div>
      <progress aria-label="Cards done" value={round.at} max={round.keys.length} />
      <div className="card-space" ref={page}>
        <article className="card reading" aria-label={`Card ${round.at + 1}`}>
          <header><h2>{ASK(card, reversed)}</h2><span className="hint">{lectures.join(', ')}</span></header>
          <div className="prompt" id="prompt">
            {card.kind === 'term' && !reversed ? term : snippet(card.prompt)}
          </div>
          {round.shown && (
            <div className="answer" ref={answer} tabIndex={-1} role="group" aria-label="Answer">
              {(card.kind === 'blank' || reversed) && term}
              {card.also.length > 0 && <p className="hint">Also called {card.also.join(', ')}</p>}
              {card.answers.map((a) => (
                <div key={`${a.note} ${a.line}`}>
                  {(!reversed || card.answers.length > 1) && snippet(a.text)}
                  <button className="source" onClick={() => onOpen(a)}>In notes{card.answers.length > 1 ? `, ${a.lecture.name}` : ''}</button>
                </div>
              ))}
            </div>
          )}
        </article>
      </div>
      <div className="grade">
        {round.shown ? (
          <>
            <button className="missed" aria-pressed={before === undefined ? undefined : !before} onClick={mark(false)}>Missed it</button>
            <button className="got" aria-pressed={before} onClick={mark(true)}>Got it</button>
          </>
        ) : <button className="primary" ref={reveal} aria-describedby="prompt" onClick={once(() => go({ shown: true }))}>Show answer</button>}
      </div>
    </div>
  )
}
