import { parseLectures } from '../core/parse/lectures.ts'
import { decode, isNotesFile, nameProblem } from '../core/sync/files.ts'
import { type Disk, joinPath as join, parentPath } from './disk.ts'
import { stampOf, stampToTime } from './stamp.ts'
import { StoreError } from './storeError.ts'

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

/** Where something went back to. */
export interface Place { course: string; note: string | null }

const BETWEEN = ' › '
/** Used before, and also common inside names. */
const OLD_BETWEEN = ' - '
const EARLIER = ' earlier versions'

/** The name in the trash for a course, or for a file by its path inside the notes folder. */
const trashName = (path: string, now: number) =>
  `${stampOf(now)} ${crypto.randomUUID().slice(0, 4)} ${path.replaceAll('/', BETWEEN)}`
export const earlierVersions = (path: string) => path + EARLIER

interface Origin {
  at: number
  course: string
  /** The path inside the course, or null for the course itself. */
  file: string | null
  /** False if the names could also be read another way. */
  certain: boolean
}

/** Where something in the trash came from, or null if it can't go back. */
function originOf(item: string, dir: boolean, courses: string[]): Origin | null {
  const [, stamp, label] = /^(\S+Z) [0-9a-f]{4} (.+)$/.exec(item) ?? []
  const at = stamp ? stampToTime(stamp) : null
  if (!label || at === null) return null
  if (dir) return label.endsWith(EARLIER) || nameProblem(label) ? null : { at, course: label, file: null, certain: true }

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

/** The `.trash` folder. NoteStore makes sure that only one change happens at a time. */
export class TrashBin {
  private disk: Disk
  private root: string
  private folder: string
  private now: () => number

  constructor(disk: Disk, root: string, now: () => number) {
    this.disk = disk
    this.root = root
    this.folder = join(root, '.trash')
    this.now = now
  }

  /** Moves something here by its path inside the notes folder. Gives the name it has here. */
  async add(path: string, label = path): Promise<string> {
    const from = join(this.root, path)
    if (!(await this.disk.exists(from))) throw new StoreError('missing', 'That no longer exists.')
    await this.disk.ensureDir(this.folder)
    const item = trashName(label, this.now())
    await this.disk.move(from, join(this.folder, item))
    return item
  }

  /** Newest first. */
  async contents(): Promise<Trash> {
    const found: Trash = { deleted: [], others: [] }
    for (const { item, origin } of await this.items()) {
      const about = origin && (await this.describe(item, origin))
      if (!origin || about === null) found.others.push(item)
      else found.deleted.push({ item, course: origin.course, note: origin.file?.slice(0, -3) ?? null, at: origin.at, about })
    }
    return found
  }

  private async items() {
    if (!(await this.disk.exists(this.folder))) return []
    const courses = (await this.disk.list(this.root)).filter((e) => e.dir).map((e) => e.name)
    return (await this.disk.list(this.folder))
      .filter((e) => !e.name.startsWith('.'))
      .map((e) => ({ item: e.name, origin: originOf(e.name, e.dir, courses) }))
      .sort((a, b) => (a.item < b.item ? 1 : -1))
  }

  /** Null for anything but a note, or a course that had some. */
  private async describe(item: string, { file }: Origin): Promise<string | null> {
    const path = join(this.folder, item)
    if (file === null) {
      const notes = (await this.disk.list(path)).filter((e) => !e.dir && e.name.endsWith('.md') && !e.name.startsWith('.'))
      return notes.length ? notes.map((e) => e.name.slice(0, -3)).join(', ') : null
    }
    if (!file.endsWith('.md')) return null
    const text = decode(await this.disk.read(path))
    return parseLectures(text).map((l) => l.title).join(', ') || (/\S.*/.exec(text)?.[0].slice(0, 200) ?? '')
  }

  async restore(item: string): Promise<Place> {
    const items = await this.items()
    const origin = items.find((i) => i.item === item)?.origin
    if (!origin) throw new StoreError('missing', 'That is no longer in Deleted notes.')
    const from = join(this.folder, item)
    if (origin.file === null) {
      const course = await this.freeName(origin.course, (name) => join(this.root, name))
      await this.disk.move(from, join(this.root, course))
      return { course, note: null }
    }
    if (!origin.file.endsWith('.md')) throw new StoreError('invalid', 'Only notes and courses can be restored.')
    const { course } = origin
    const text = decode(await this.disk.read(from))
    const dir = join(this.root, course)
    await this.disk.ensureDir(dir)
    const note = await this.freeName(origin.file.slice(0, -3), (name) => join(dir, `${name}.md`))
    await this.disk.move(from, join(dir, `${note}.md`))
    await this.restorePictures(items, course, text)
    return { course, note }
  }

  /** Syncing deletes a course file by file, so a note's pictures may be here on their own. */
  private async restorePictures(items: { item: string; origin: Origin | null }[], course: string, text: string) {
    for (const { item, origin } of items) {
      if (origin?.course !== course || !origin.file?.startsWith('images/') || !text.includes(origin.file)) continue
      const picture = join(this.root, course, origin.file)
      if (await this.disk.exists(picture)) continue
      await this.disk.ensureDir(parentPath(picture))
      await this.disk.move(join(this.folder, item), picture)
    }
  }

  private async freeName(name: string, pathOf: (name: string) => string) {
    let free = name
    for (let n = 1; await this.disk.exists(pathOf(free)); n++) free = `${name.slice(0, 80)} (restored${n > 1 ? ` ${n}` : ''})`
    return free
  }

  /** Only names found here are ever used, so nothing outside can be reached. */
  async empty(names: string[]): Promise<void> {
    const items = await this.items()
    const staying = items.filter((i) => !names.includes(i.item))
    for (const { item, origin } of items.filter((i) => names.includes(i.item))) {
      await this.disk.removeAll(join(this.folder, item))
      if (!origin?.certain || !origin.file?.endsWith('.md')) continue
      const { course, file } = origin
      const history = join(this.root, course, '.history', file.slice(0, -3))
      const wanted = staying.some((i) => i.origin?.course === course && i.origin.file === file) || (await this.disk.exists(join(this.root, course, file)))
      if (!wanted && (await this.disk.exists(history))) await this.disk.removeAll(history)
    }
  }
}
