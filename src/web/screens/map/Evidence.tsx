import type { Place } from '../../../core/parse/text.ts'
import type { Mention } from '../../../core/study/map.ts'

/** A line from the notes, which opens there. */
export function Evidence({ mention, fallback = '', onOpen }: { mention: Mention; /** Shown for a line with no words of its own */ fallback?: string; onOpen: (place: Place) => void }) {
  return (
    <button className="evidence" title="Open in your notes" onClick={() => onOpen(mention)}>
      {mention.text || fallback} <span className="from">{mention.lecture}</span>
    </button>
  )
}
