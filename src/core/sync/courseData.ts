import { mergeCourseInfo } from './courseInfo.ts'
import { mergeResults, readResults, writeResults } from './results.ts'

/** Combines two changed copies of a file. `base` is the copy both started from, if known. */
type Merge = (base: string | null, mine: string, theirs: string) => string

/** What is saved with a course besides its notes. A file listed here is stored, synced and removed with its course. */
const COURSE_DATA: Record<string, Merge> = {
  'course.json': mergeCourseInfo,
  'practice.json': (_, mine, theirs) => writeResults(mergeResults(readResults(mine), readResults(theirs))),
}

/** How to combine a course's data file, or undefined when the path isn't one. */
export function courseDataMerge(path: string): Merge | undefined {
  const [course, file, ...deeper] = path.split('/')
  return course && file && !deeper.length && Object.hasOwn(COURSE_DATA, file) ? COURSE_DATA[file] : undefined
}
