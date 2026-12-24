/** What is remembered about a course besides its notes. Saved as course.json and synced. */
export interface CourseInfo { dismissed: string[] }

export function readCourseInfo(text: string | null): CourseInfo {
  try {
    const { dismissed } = JSON.parse(text ?? '{}')
    return { dismissed: Array.isArray(dismissed) ? dismissed.filter((d) => typeof d === 'string') : [] }
  } catch {
    return { dismissed: [] } // the worst case is that dismissed gaps come back
  }
}

/** Always in the same order, so two devices with the same content have the same file. */
export const writeCourseInfo = ({ dismissed }: CourseInfo) =>
  `${JSON.stringify({ dismissed: [...new Set(dismissed)].sort() }, null, 2)}\n`

/** Keeps what either device added, and drops what either one removed. */
export function mergeCourseInfo(base: string | null, mine: string, theirs: string): string {
  const [b, m, t] = [base, mine, theirs].map((text) => new Set(readCourseInfo(text).dismissed)) as [Set<string>, Set<string>, Set<string>]
  return writeCourseInfo({ dismissed: [...m, ...t].filter((id) => (m.has(id) && t.has(id)) || !b.has(id)) })
}
