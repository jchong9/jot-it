import { isNotesFile } from '../core/sync/files.ts'

/** Something deleted that can be brought back. `note` is null for a whole course. */
export interface Deleted {
  /** What it is called in the trash. */
  item: string
  course: string
  note: string | null
  /** When it was deleted. */
  at: number
  /** What is in it, to recognize it by. */
  about: string
}
/** `others` are left behind by syncing and renaming, such as pictures. */
export interface Trash { deleted: Deleted[]; others: string[] }

const BETWEEN = ' › '
/** Used before, and also common inside names. */
const OLD_BETWEEN = ' - '
const EARLIER = ' earlier versions'

export const stampOf = (time: number) => new Date(time).toISOString().replaceAll(':', '-')
export function stampToTime(stamp: string): number | null {
  const time = Date.parse(stamp.replace(/T(\d\d)-(\d\d)-/, 'T$1:$2:'))
  return Number.isNaN(time) ? null : time
}

/** The name in the trash for a course, or for a file by its path inside the notes folder. */
export const trashName = (path: string, now: number) =>
  `${stampOf(now)} ${crypto.randomUUID().slice(0, 4)} ${path.replaceAll('/', BETWEEN)}`
export const earlierVersions = (path: string) => path + EARLIER

export interface Origin {
  at: number
  course: string
  /** The path inside the course, or null for the course itself. */
  file: string | null
  /** False if the names could also be read another way. */
  certain: boolean
}

/** Where something in the trash came from, or null if it can't go back. */
export function originOf(item: string, dir: boolean, courses: string[]): Origin | null {
  const [, stamp, label] = /^(\S+Z) [0-9a-f]{4} (.+)$/.exec(item) ?? []
  const at = stamp ? stampToTime(stamp) : null
  if (!label || at === null) return null
  if (dir) return label.endsWith(EARLIER) ? null : { at, course: label, file: null, certain: true }

  const between = label.includes(BETWEEN) ? BETWEEN : OLD_BETWEEN
  const words = label.split(between)
  const ways = words.slice(1).map((_, i) => {
    const rest = words.slice(i + 1)
    const picture = rest[0] === 'images' && rest.length > 1 && !label.endsWith('.md')
    return { course: words.slice(0, i + 1).join(between), file: picture ? `images/${rest.slice(1).join(between)}` : rest.join(between) }
  }).filter((way) => isNotesFile(`${way.course}/${way.file}`))
  const best = ways.find((way) => courses.includes(way.course)) ?? ways[0]
  return best ? { at, ...best, certain: ways.length === 1 } : null
}
