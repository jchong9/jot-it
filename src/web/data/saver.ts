export type SaveState = 'saved' | 'saving' | 'error' | 'conflict'
export interface Current { text: string; version: string }

export class ConflictError extends Error {
  readonly code = 'conflict'
  current: Current
  constructor(current: Current) {
    super('This note was changed somewhere else.')
    this.current = current
  }
}

const PAUSE = 600
const LONGEST_WAIT = 3000
const RETRY = 4000

/** Saves one note as it is edited. Unsaved text stays in `pending` until the server confirms it. */
export class Saver {
  conflict: Current | null = null
  version: string
  private save: (text: string, version: string) => Promise<string>
  private notify: (state: SaveState) => void
  private pending: string | null = null
  private running: Promise<void> | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private waitingSince = 0

  constructor(
    version: string,
    save: (text: string, version: string) => Promise<string>,
    notify: (state: SaveState) => void,
  ) {
    this.version = version
    this.save = save
    this.notify = notify
  }

  get dirty() { return this.pending !== null || this.running !== null }

  edit(text: string) {
    if (this.pending === null) this.waitingSince = Date.now()
    this.pending = text
    if (this.conflict) return
    this.notify('saving')
    this.schedule(Math.max(0, Math.min(PAUSE, this.waitingSince + LONGEST_WAIT - Date.now())))
  }

  /** Saves now. False means there is still unsaved text. */
  async flush(): Promise<boolean> {
    clearTimeout(this.timer)
    this.running ??= this.run().finally(() => { this.running = null })
    await this.running
    return this.pending === null
  }

  /** Continue from this version after the user has settled a conflict. */
  resolved(version: string) {
    this.version = version
    this.conflict = null
    this.pending = null
    this.notify('saved')
  }

  dispose() { clearTimeout(this.timer) }

  private schedule(delay: number) {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.flush(), delay)
  }

  private async run() {
    while (this.pending !== null && !this.conflict) {
      const text = this.pending
      this.waitingSince = Date.now()
      try {
        this.version = await this.save(text, this.version)
        if (this.pending === text) this.pending = null
        if (this.pending === null) this.notify('saved')
      } catch (e) {
        if (e instanceof ConflictError) {
          this.conflict = e.current
          this.notify('conflict')
        } else {
          this.notify('error')
          this.schedule(RETRY)
        }
        return
      }
    }
  }
}
