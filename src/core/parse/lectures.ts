import { HEADING_DATE } from './lines.ts'
import { fencedLines } from './markup.ts'

export interface Lecture {
  /** 1-based line of the heading */
  line: number
  number: number | null
  title: string
  date: string | null
}

/** Every top-level (`# `) heading starts a lecture. */
export function parseLectures(text: string): Lecture[] {
  const fenced = fencedLines(text)
  const lectures: Lecture[] = []
  text.split('\n').forEach((raw, i) => {
    const heading = /^# +(.+)$/.exec(raw.trimEnd())?.[1]
    if (!heading || fenced.has(i + 1)) return
    const date = HEADING_DATE.exec(heading)?.[1] ?? null
    const rest = heading.replace(HEADING_DATE, '').trim()
    const numbered = /^lec(?:ture)?\.?\s*(\d+)\b\s*[:.–—-]?\s*(.*)$/i.exec(rest)
    const number = numbered ? Number(numbered[1]) : null
    lectures.push({
      line: i + 1,
      number,
      title: (numbered ? numbered[2] || `Lecture ${number}` : rest) || 'Untitled',
      date,
    })
  })
  return lectures
}

/** How a lecture is named outside its own note. */
export const lectureName = ({ number, title }: Pick<Lecture, 'number' | 'title'>) =>
  number === null || title === `Lecture ${number}` ? title : `Lecture ${number}: ${title}`

/** Which lecture each line of a note belongs to. Lines above the first one, or without one, go under the note's own name. */
export function lectureFinder(note: string, text: string) {
  const own = parseLectures(text).map((l) => ({ id: `${note}:${l.line}`, name: lectureName(l), note, line: l.line }))
  const loose = { id: `${note}:0`, name: note, note, line: 1 }
  return { own, loose, at: (line: number) => own.findLast((l) => l.line <= line) ?? loose }
}

export function newLectureHeading(existing: (number | null)[], date: string): string {
  const next = Math.max(0, ...existing.map((n) => n ?? 0)) + 1
  return `# Lecture ${next}: Untitled (${date})`
}
