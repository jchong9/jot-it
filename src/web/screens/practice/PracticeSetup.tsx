import { saying } from '../../../core/parse/text.ts'
import { type Card, type CardKind, nextRound } from '../../../core/study/practice.ts'
import { lastChoices, type PracticeChoices } from '../../state/practiceChoices.ts'
import { type PracticeProps, useScope } from './practiceState.ts'

const KINDS: [CardKind, string][] = [['term', 'Definitions'], ['question', 'Questions'], ['blank', 'Fill in the blank']]
const cards = (n: number) => `${n} ${n === 1 ? 'card' : 'cards'}`

/** Choosing what to practice. */
export function PracticeSetup(props: PracticeProps & { onStart: (cards: Card[]) => void }) {
  const { deck, results, markup, choices, onChoices, state, onState, onStart, onOpen, onGaps, onWrite } = props
  const { lectures, terms, scope, within, chosen } = useScope(props)
  const choose = (next: PracticeChoices) => { lastChoices.set(next); onChoices(next) }
  const count = (kind: CardKind) => within.filter((c) => c.kind === kind).length
  const last = (test: (got: boolean | undefined) => boolean) => chosen.filter((c) => test(results[c.id]?.got)).length
  const next = nextRound(chosen, results, '')

  const waiting = deck.waiting > 0 && (
    <p className="hint">
      {deck.waiting === 1 ? '1 unfinished note becomes a card' : `${deck.waiting} unfinished notes become cards`} once you complete {deck.waiting === 1 ? 'it' : 'them'}. <button className="instead" onClick={onGaps}>Work through gaps</button>
    </p>
  )
  const unnamed = deck.unnamed.length > 0 && (
    <details>
      <summary>{deck.unnamed.length} key {deck.unnamed.length === 1 ? 'point isn’t a card' : 'points aren’t cards'}</summary>
      <p className="hint">A key point becomes a card when it names a concept you’ve defined, which is then left blank.</p>
      <ul>{deck.unnamed.map((p) => <li key={`${p.note} ${p.line}`}><button title="Open in your notes" onClick={() => onOpen(p)}>{saying(p.text, markup)}</button></li>)}</ul>
    </details>
  )
  if (!deck.cards.length) {
    return (
      <div className="page practice-setup">
        <h2>No cards yet</h2>
        <p>Cards are made from what you mark in your notes:</p>
        <ul className="samples">
          <li><span className="hl-definition">Hash table</span> {markup.definition} finds values by key</li>
          <li>{markup.question} <span className="hl-question">Why use a prime size?</span> {markup.definition} fewer clashes</li>
          <li>{markup.key} <span className="hl-key">A hash table slows down as it fills up</span></li>
        </ul>
        {waiting}
        {unnamed}
        <button className="primary" onClick={onWrite}>Go to your notes</button>
      </div>
    )
  }
  return (
    <div className="page practice-setup">
      <label>
        What to practice
        <select value={scope} onChange={(e) => onState({ ...state, scope: e.target.value })}>
          <option value="">The whole course</option>
          <optgroup label="One lecture">{lectures.map(([id, name]) => <option key={id} value={`lecture:${id}`}>{name}</option>)}</optgroup>
          {terms.length > 0 && <optgroup label="A concept and what it connects to">{terms.map((c) => <option key={c.key} value={`concept:${c.key}`}>{c.name}</option>)}</optgroup>}
        </select>
      </label>
      <div>
        <h2>Cards</h2>
        <div className="choices" role="group" aria-label="Cards">
          {KINDS.map(([kind, label]) => (
            <button
              key={kind} aria-pressed={choices.kinds.includes(kind)}
              onClick={() => choose({ ...choices, kinds: choices.kinds.includes(kind) ? choices.kinds.filter((k) => k !== kind) : [...choices.kinds, kind] })}
            >
              {label} <span className="number">{count(kind)}</span>
            </button>
          ))}
        </div>
      </div>
      {choices.kinds.includes('term') && count('term') > 0 && (
        <div>
          <h2>For definitions, show</h2>
          <div className="modes" role="group" aria-label="For definitions, show">
            <button aria-pressed={!choices.reversed} onClick={() => choose({ ...choices, reversed: false })}>The term</button>
            <button aria-pressed={choices.reversed} onClick={() => choose({ ...choices, reversed: true })}>The meaning</button>
          </div>
        </div>
      )}
      <div className="ready">
        <button className="primary" disabled={!chosen.length} onClick={() => onStart(nextRound(chosen, results, new Date().toISOString()))}>
          {chosen.length ? `Practice ${chosen.length > next.length ? `${next.length} of ${cards(chosen.length)}` : cards(chosen.length)}` : 'Practice'}
        </button>
        {chosen.length ? (
          <dl>
            <div><dt>Missed last time</dt><dd>{last((g) => g === false)}</dd></div>
            <div><dt>New</dt><dd>{last((g) => g === undefined)}</dd></div>
            <div><dt>Got last time</dt><dd>{last((g) => g === true)}</dd></div>
          </dl>
        ) : <p className="hint">{within.length ? 'Choose at least one kind of card that has some.' : 'There are no cards here.'}</p>}
        {chosen.length > next.length && <p className="hint">Cards you missed come first, then new ones, then those you haven’t seen for longest.</p>}
      </div>
      {waiting}
      {unnamed}
    </div>
  )
}
