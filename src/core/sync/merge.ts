import { diff3Merge, diffComm } from 'node-diff3'

export interface Merged {
  text: string
  /** False when both sides rewrote the same lines, and both versions were kept. */
  clean: boolean
}

/**
 * Combines two edited copies of a note. `base` is the copy both started from, if known.
 * No line written on either side is ever dropped without the other side having deleted or replaced it.
 */
export function mergeNotes(base: string | null, mine: string, theirs: string, unfinished = '???'): Merged {
  const a = mine.split('\n')
  const b = theirs.split('\n')
  // Without a starting point, treat the lines both copies share as the original.
  const o = base?.split('\n') ?? diffComm(a, b).flatMap((part) => ('common' in part ? (part.common as string[]) : []))
  const out: string[] = []
  let clean = true
  for (const part of diff3Merge(a, o, b, { excludeFalseConflicts: true })) {
    if (part.ok) {
      out.push(...part.ok)
    } else if (part.conflict) {
      const { a: ours, b: other, o: original } = part.conflict
      const onlyAdded = base !== null && original.every((line) => !line.trim())
      if (onlyAdded) {
        // Both devices added lines in the same place, such as the end. Keep both.
        out.push(...trimEnd(other), ...ours)
      } else {
        clean = false
        out.push(`${unfinished} Edited on two devices. Keep the version you want:`, ...ours, `${unfinished} The other version:`, ...other, `${unfinished} End of the two versions`)
      }
    }
  }
  return { text: out.join('\n'), clean }
}

function trimEnd(lines: string[]) {
  const end = lines.findLastIndex((line) => line.trim())
  return lines.slice(0, end + 1)
}
