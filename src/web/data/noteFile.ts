import { mergeNotes } from '../../core/sync/merge.ts'
import type { NoteContent, NotesApi } from './api.ts'
import { ConflictError, Saver, type SaveState } from './saver.ts'

interface Editing {
  /** What is in the editor now, or null if there isn't one. */
  text: () => string | null
  /** Shows text that came from somewhere else. */
  takeIn: (text: string) => void
  onState: (state: SaveState) => void
  onSaved: () => void
}

/** The file behind the open note: saves edits, and combines them with changes made elsewhere. */
export class NoteFile {
  private storage: Pick<NotesApi, 'readNote' | 'saveNote'>
  private at: { course: string; note: string }
  private editing: Editing
  private saver: Saver
  /** The text as it last was on disk: the starting point when combining changes. */
  private onDisk: string
  private closed = false

  constructor(storage: NoteFile['storage'], at: NoteFile['at'], { text, version }: NoteContent, editing: Editing) {
    this.storage = storage
    this.at = at
    this.editing = editing
    this.onDisk = text
    this.saver = new Saver(version, (t, v) => this.save(t, v), (state) => { if (!this.closed) editing.onState(state) })
  }

  /** Whether there is text that isn't on disk yet. */
  get dirty() { return this.saver.dirty }

  edit(text: string) { this.saver.edit(text) }

  /** Saves now. False means there is still unsaved text. */
  flush() { return this.saver.flush() }

  /** Another note is taking its place. */
  close() {
    this.closed = true
    this.saver.dispose()
  }

  private async save(text: string, version: string) {
    const { course, note } = this.at
    try {
      const next = await this.storage.saveNote(course, note, text, version)
      this.onDisk = text
      this.editing.onSaved()
      return next
    } catch (e) {
      const mine = this.editing.text()
      if (!(e instanceof ConflictError) || this.closed || mine === null) throw e
      // Changed elsewhere while typing. If the edits don't overlap, combine them and carry on.
      const merged = mergeNotes(this.onDisk, mine, e.current.text)
      if (!merged.clean) throw e
      this.onDisk = e.current.text
      this.editing.takeIn(merged.text)
      this.saver.edit(merged.text)
      return e.current.version
    }
  }

  /** Shows what changed on disk, unless there are edits of your own to save first. */
  async pickUp() {
    if (this.dirty) return
    const { text, version } = await this.storage.readNote(this.at.course, this.at.note)
    if (this.closed || this.dirty || version === this.saver.version) return
    this.onDisk = text
    this.editing.takeIn(text)
    this.saver.resolved(version)
  }

  /**
   * Settles a conflict your way or theirs. Both texts pass through the saved versions, so neither choice
   * destroys the other. Choosing theirs gives the note to open afresh.
   */
  async settle(keep: 'mine' | 'theirs'): Promise<NoteContent | null> {
    const { course, note } = this.at
    const mine = this.editing.text()
    const theirs = this.saver.conflict
    if (mine === null || !theirs) return null
    const version = await this.storage.saveNote(course, note, mine, theirs.version, true)
    if (keep === 'theirs') {
      return { text: theirs.text, version: await this.storage.saveNote(course, note, theirs.text, version, true) }
    }
    this.onDisk = mine
    this.saver.resolved(version)
    const typedSince = this.editing.text()
    if (typedSince !== null && typedSince !== mine) this.edit(typedSince)
    return null
  }
}
