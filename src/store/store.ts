import { type Concept, findConcepts } from '../core/parse/concepts.ts'
import { type Lecture, parseLectures } from '../core/parse/lectures.ts'
import { checkMarkup, DEFAULT_MARKUP, type Markup } from '../core/parse/markup.ts'
import { courseDataMerge } from '../core/sync/courseData.ts'
import { type Bytes, decode, encode, fingerprint, isNotesFile, nameProblem } from '../core/sync/files.ts'
import { type Disk, joinPath as join, parentPath } from './disk.ts'

export interface NoteContent { text: string; version: string }
export interface NoteSummary { name: string; lectures: Lecture[]; concepts: Concept[] }
export interface CourseSummary { name: string; notes: NoteSummary[] }

type Code = 'invalid' | 'missing' | 'exists' | 'conflict'

export class StoreError extends Error {
  code: Code
  current?: NoteContent
  constructor(code: Code, message: string, current?: NoteContent) {
    super(message)
    this.code = code
    this.current = current
  }
}

const HISTORY_GAP = 5 * 60_000
const HISTORY_LIMIT = 100

const hash = (text: string) => fingerprint(encode(text))
const isCode = (e: unknown, ...codes: string[]) => codes.includes((e as { code?: string } | null)?.code ?? '')

function clean(name: string): string {
  const value = name.trim().normalize('NFC')
  const problem = nameProblem(value)
  if (problem) throw new StoreError('invalid', problem)
  return value
}

/** Courses are folders and notes are Markdown files, named as the user sees them. */
export class NoteStore {
  private disk: Disk
  private root: string
  private now: () => number
  private queue: Promise<unknown> = Promise.resolve()

  private lock: <T>(work: () => Promise<T>) => Promise<T>

  /** `lock` keeps other open tabs out while this one changes files. */
  constructor(disk: Disk, root: string, now: () => number = Date.now, lock: <T>(work: () => Promise<T>) => Promise<T> = (work) => work()) {
    this.disk = disk
    this.root = root
    this.now = now
    this.lock = lock
  }

  /** Changes run one at a time so a check and its write can't be interleaved. */
  private exclusive<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(() => this.lock(work))
    this.queue = result.catch(() => {})
    return result
  }

  private courseDir(course: string) { return join(this.root, clean(course)) }
  private notePath(course: string, note: string) { return join(this.courseDir(course), `${clean(note)}.md`) }
  private historyDir(course: string, note: string) { return join(this.courseDir(course), '.history', clean(note)) }

  async readMarkup(): Promise<Markup> {
    try {
      return checkMarkup(JSON.parse(await this.readText(join(this.root, 'markup.json'))))
    } catch (e) {
      if (isCode(e, 'ENOENT')) return DEFAULT_MARKUP
      throw new StoreError('invalid', 'markup.json in your notes folder is damaged, so the standard markup is in use. Saving under Settings > Customize markup replaces it.')
    }
  }

  saveMarkup(value: unknown): Promise<Markup> {
    return this.exclusive(async () => {
      let markup: Markup
      try {
        markup = checkMarkup(value)
      } catch (e) {
        throw new StoreError('invalid', (e as Error).message)
      }
      await this.disk.ensureDir(this.root)
      await this.replace(join(this.root, 'markup.json'), encode(`${JSON.stringify(markup, null, 2)}\n`))
      return markup
    })
  }

  async listCourses(): Promise<CourseSummary[]> {
    await this.disk.ensureDir(this.root)
    const markup = await this.readMarkup().catch(() => DEFAULT_MARKUP)
    const order = new Intl.Collator('en', { numeric: true }).compare
    const folders = (await this.disk.list(this.root))
      .filter((e) => e.dir && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort(order)
    return Promise.all(folders.map(async (name) => {
      const files = (await this.disk.list(join(this.root, name)))
        .filter((e) => !e.dir && e.name.endsWith('.md') && !e.name.startsWith('.'))
        .map((e) => e.name)
        .sort(order)
      const notes = await Promise.all(files.map(async (file) => {
        const text = await this.readText(join(this.root, name, file))
        return { name: file.slice(0, -3), lectures: parseLectures(text), concepts: findConcepts(text, markup) }
      }))
      return { name, notes }
    }))
  }

  createCourse(course: string) {
    return this.exclusive(async () => {
      const dir = this.courseDir(course)
      await this.disk.ensureDir(this.root)
      try {
        await this.disk.makeDir(dir)
      } catch (e) {
        if (isCode(e, 'EEXIST')) throw new StoreError('exists', 'You already have a course with that name.')
        throw e
      }
      await this.disk.write(join(dir, 'Notes.md'), encode(''))
    })
  }

  createNote(course: string, note: string) {
    return this.exclusive(async () => {
      try {
        await this.disk.write(this.notePath(course, note), encode(''), { mustBeNew: true })
      } catch (e) {
        if (isCode(e, 'EEXIST')) throw new StoreError('exists', 'This course already has a note with that name.')
        if (isCode(e, 'ENOENT')) throw new StoreError('missing', 'That course no longer exists.')
        throw e
      }
    })
  }

  async readNote(course: string, note: string): Promise<NoteContent> {
    try {
      const text = await this.readText(this.notePath(course, note))
      return { text, version: await hash(text) }
    } catch (e) {
      if (isCode(e, 'ENOENT', 'ENOTDIR')) throw new StoreError('missing', 'That note no longer exists.')
      throw e
    }
  }

  saveNote(course: string, note: string, text: string, version: string, keepPrevious = false) {
    return this.exclusive(async () => {
      const current = await this.readNote(course, note)
      if (current.version !== version) {
        throw new StoreError('conflict', 'This note was changed somewhere else.', current)
      }
      if (current.text === text) return { version }
      await this.keepVersion(course, note, current.text, keepPrevious)
      await this.replace(this.notePath(course, note), encode(text))
      return { version: await hash(text) }
    })
  }

  private async keepVersion(course: string, note: string, text: string, always: boolean) {
    if (!text) return
    const dir = this.historyDir(course, note)
    await this.disk.ensureDir(dir)
    const kept = (await this.disk.list(dir)).map((e) => e.name).filter((f) => f.endsWith('.md')).sort()
    const lastTime = (kept.length ? stampToTime(kept.at(-1)!) : null) ?? -Infinity
    if (!always && this.now() - lastTime < HISTORY_GAP) return
    const stamp = new Date(this.now()).toISOString().replaceAll(':', '-')
    await this.disk.write(join(dir, `${stamp}.md`), encode(text))
    for (const old of kept.slice(0, Math.max(0, kept.length + 1 - HISTORY_LIMIT))) await this.disk.remove(join(dir, old))
  }

  renameCourse(from: string, to: string) {
    return this.exclusive(() => this.move(this.courseDir(from), this.courseDir(to), 'course'))
  }

  renameNote(course: string, from: string, to: string) {
    return this.exclusive(async () => {
      await this.move(this.notePath(course, from), this.notePath(course, to), 'note')
      const oldHistory = this.historyDir(course, from)
      const newHistory = this.historyDir(course, to)
      if (oldHistory.toLowerCase() !== newHistory.toLowerCase() && (await this.disk.exists(newHistory))) {
        await this.trash(newHistory, `${to} earlier versions`) // left by a deleted note
      }
      if (await this.disk.exists(oldHistory)) await this.disk.move(oldHistory, newHistory)
    })
  }

  private async move(from: string, to: string, what: string) {
    if (!(await this.disk.exists(from))) throw new StoreError('missing', `That ${what} no longer exists.`)
    // The Mac file system ignores capitals, so changing only those is not a clash.
    if (from.toLowerCase() !== to.toLowerCase() && (await this.disk.exists(to))) {
      throw new StoreError('exists', `Another ${what} already has that name.`)
    }
    await this.disk.move(from, to)
  }

  deleteCourse(course: string) {
    return this.exclusive(() => this.trash(this.courseDir(course), clean(course)))
  }

  deleteNote(course: string, note: string) {
    return this.exclusive(() => this.trash(this.notePath(course, note), `${clean(course)} - ${clean(note)}.md`))
  }

  /** Puts back something just deleted, by the name it has in the trash. */
  restore(item: string, course: string, note: string | null) {
    return this.exclusive(async () => {
      if (item.startsWith('.') || /[/\\]/.test(item)) throw new StoreError('invalid', 'That isn’t in the trash.')
      if (note !== null) await this.disk.ensureDir(this.courseDir(course))
      await this.move(join(this.root, '.trash', item), note === null ? this.courseDir(course) : this.notePath(course, note), note === null ? 'course' : 'note')
    })
  }

  private async trash(path: string, label: string): Promise<string> {
    if (!(await this.disk.exists(path))) throw new StoreError('missing', 'That no longer exists.')
    const bin = join(this.root, '.trash')
    await this.disk.ensureDir(bin)
    const stamp = new Date(this.now()).toISOString().replaceAll(':', '-')
    const item = `${stamp} ${crypto.randomUUID().slice(0, 4)} ${label}`
    await this.disk.move(path, join(bin, item))
    return item
  }

  private readText = async (path: string) => decode(await this.disk.read(path))

  /** Writes a full copy first, so a crash can't leave half a file. */
  private async replace(path: string, data: Bytes) {
    const temporary = join(parentPath(path), `.${crypto.randomUUID()}.tmp`)
    try {
      await this.disk.write(temporary, data)
      await this.disk.move(temporary, path)
    } catch (e) {
      await this.disk.remove(temporary).catch(() => {})
      throw e
    }
  }

  // Whole files, for images and for syncing between devices.

  /** Every note, image and setting, with its fingerprint. */
  async files(): Promise<Record<string, string>> {
    await this.disk.ensureDir(this.root)
    const found: Record<string, string> = {}
    const visit = async (folder: string) => {
      for (const { name, dir } of await this.disk.list(join(this.root, folder))) {
        const path = join(folder, name)
        if (name.startsWith('.')) continue
        if (dir && (!folder || name === 'images') && path.split('/').length <= 2) await visit(path)
        else if (!dir && isNotesFile(path)) found[path] = await fingerprint(await this.disk.read(join(this.root, path)))
      }
    }
    await visit('')
    return found
  }

  private filePath(path: string) {
    if (!isNotesFile(path)) throw new StoreError('invalid', 'That isn’t a notes file.')
    return join(this.root, path)
  }

  async readFile(path: string): Promise<Bytes> {
    try {
      return await this.disk.read(this.filePath(path))
    } catch (e) {
      if (isCode(e, 'ENOENT', 'ENOTDIR')) throw new StoreError('missing', 'That file no longer exists.')
      throw e
    }
  }

  /** `expected` is the fingerprint being replaced, or null for a new file. */
  writeFile(path: string, data: Bytes, expected: string | null): Promise<void> {
    return this.exclusive(async () => {
      const target = this.filePath(path)
      const current = await this.expect(path, expected)
      const [course, note] = path.split('/')
      if (current && note?.endsWith('.md')) await this.keepVersion(course!, note.slice(0, -3), decode(current), false)
      await this.disk.ensureDir(parentPath(target))
      await this.replace(target, data)
    })
  }

  removeFile(path: string, expected: string): Promise<void> {
    return this.exclusive(async () => {
      await this.expect(path, expected)
      await this.trash(this.filePath(path), path.replaceAll('/', ' - '))
      const course = path.split('/')[0]!
      const left = Object.keys(await this.files()).some((f) => f.startsWith(`${course}/`) && !courseDataMerge(f))
      if (!left && path.includes('/')) await this.trash(this.courseDir(course), course)
    })
  }

  private async expect(path: string, expected: string | null): Promise<Bytes | null> {
    const current = (await this.disk.exists(this.filePath(path))) ? await this.disk.read(this.filePath(path)) : null
    if ((current && (await fingerprint(current))) !== expected) {
      throw new StoreError('conflict', 'This file was changed somewhere else.')
    }
    return current
  }

  /** What both sides looked like when they last matched. */
  async readSyncState(): Promise<Record<string, string>> {
    try {
      const value = JSON.parse(await this.readText(join(this.root, '.sync.json')))
      return value && typeof value === 'object' ? value : {}
    } catch {
      return {} // starting over only means more merging, never lost text
    }
  }

  saveSyncState(state: Record<string, string>): Promise<void> {
    return this.exclusive(async () => {
      await this.disk.ensureDir(this.root)
      await this.replace(join(this.root, '.sync.json'), encode(JSON.stringify(state)))
    })
  }
}

function stampToTime(file: string): number | null {
  const time = Date.parse(file.slice(0, -3).replace(/T(\d\d)-(\d\d)-/, 'T$1:$2:'))
  return Number.isNaN(time) ? null : time
}
