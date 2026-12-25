import { sync, type SyncResult } from '../../core/sync/sync.ts'
import { api } from './api.ts'
import { connectGitHub, gitHubFiles, type GitHubSettings, SyncProblem } from './github.ts'
import { remembered } from './remembered.ts'

export interface SyncStatus {
  state: 'off' | 'waiting' | 'syncing' | 'synced' | 'offline' | 'problem'
  repo?: string
  message?: string
  at?: Date
}

export interface SyncHooks {
  /** Save what is being typed. */
  before: () => Promise<void>
  after: (result: SyncResult) => Promise<void>
  unfinished: () => string | undefined
  onStatus: (status: SyncStatus) => void
}

const connection = remembered('github', (saved) => {
  const known = saved as GitHubSettings | null
  return known?.repo && known.token && known.branch ? known : null
})

export class Syncer {
  private hooks: SyncHooks
  private settings: GitHubSettings | null = null
  private remote: ReturnType<typeof gitHubFiles> | null = null
  private running: Promise<void> | null = null
  private again = false
  private failing = false
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(hooks: SyncHooks) {
    this.hooks = hooks
    this.use(connection.get())
  }

  private use(settings: GitHubSettings | null) {
    this.settings = settings
    this.remote = settings && gitHubFiles(settings)
    this.hooks.onStatus(settings ? { state: 'waiting', repo: settings.repo } : { state: 'off' })
  }

  async connect(repo: string, token: string) {
    const settings = await connectGitHub(repo, token)
    if (settings.repo !== this.settings?.repo) await api.saveSyncState({}) // a different place has a different past
    connection.set(settings)
    this.use(settings)
    void navigator.storage?.persist?.() // ask the browser not to clear the notes to save space
    await this.run()
  }

  disconnect() {
    clearTimeout(this.timer)
    connection.clear()
    this.use(null)
  }

  /** Syncs after a pause in typing. */
  soon(delay = 5000) {
    if (!this.settings) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.run(), delay)
  }

  /** Never throws: problems are reported through the status. */
  run(): Promise<void> {
    if (!this.settings) return Promise.resolve()
    if (this.running) {
      this.again = true
      return this.running
    }
    clearTimeout(this.timer)
    this.running = this.once().finally(() => {
      this.running = null
      if (this.again) {
        this.again = false
        this.soon(500)
      }
    })
    return this.running
  }

  private async once() {
    const { settings, remote } = this
    const report = (status: SyncStatus) => {
      if (this.settings !== settings) return
      this.failing = status.state === 'problem'
      this.hooks.onStatus({ repo: settings!.repo, ...status })
    }
    // Most syncs are over in a moment; only mention one that takes a while.
    const slow = setTimeout(() => { if (!this.failing) report({ state: 'syncing' }) }, 800)
    try {
      await this.hooks.before()
      const result = await navigator.locks.request('note-sync', () => sync(api, remote!, this.hooks.unfinished()))
      await this.hooks.after(result)
      clearTimeout(slow)
      report({ state: 'synced', at: new Date() })
    } catch (e) {
      clearTimeout(slow)
      const offline = e instanceof SyncProblem && e.offline
      report({ state: offline ? 'offline' : 'problem', message: (e as Error).message })
    }
  }
}
