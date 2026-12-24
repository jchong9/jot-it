import type { CardKind } from '../../core/study/practice.ts'
import { remembered } from '../data/remembered.ts'

export interface PracticeChoices {
  kinds: CardKind[]
  /** Ask for terms by their meaning. */
  reversed: boolean
}
const KINDS: CardKind[] = ['term', 'question', 'blank']

/** What you last chose to practice. */
export const lastChoices = remembered<PracticeChoices>('practice', (saved) => {
  const { kinds, reversed } = (saved ?? {}) as Partial<PracticeChoices>
  return Array.isArray(kinds) ? { kinds: KINDS.filter((k) => kinds.includes(k)), reversed: reversed === true } : { kinds: KINDS, reversed: false }
})
