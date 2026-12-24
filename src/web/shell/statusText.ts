import type { SaveState } from '../data/saver.ts'
import type { SyncStatus } from '../data/syncer.ts'

export const SAVE_TEXT: Record<SaveState, string> = {
  saved: 'Saved',
  saving: 'Saving…',
  error: 'Not saved. Trying again…',
  conflict: 'Not saved',
}

export const SYNC_TEXT: Record<SyncStatus['state'], string> = {
  off: 'Saved',
  waiting: 'Saved',
  syncing: 'Syncing…',
  synced: 'Synced',
  offline: 'Saved, offline',
  problem: 'Saved, not synced',
}
