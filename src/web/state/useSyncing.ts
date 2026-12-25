import { useEffect, useRef, useState } from 'react'
import { type SyncHooks, Syncer, type SyncStatus } from '../data/syncer.ts'

const EVERY = 30_000

/** Keeps the notes in step with your other devices: regularly, and on leaving, returning or reconnecting. */
export function useSyncing(hooks: Omit<SyncHooks, 'onStatus'>) {
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({ state: 'off' })
  const syncer = useRef<Syncer | null>(null)
  const latest = useRef(hooks)
  latest.current = hooks

  useEffect(() => {
    const mine = new Syncer({
      before: () => latest.current.before(),
      after: (result) => latest.current.after(result),
      unfinished: () => latest.current.unfinished(),
      onStatus: setSyncStatus,
    })
    syncer.current = mine
    mine.soon(300)
    const now = () => { if (!document.hidden) void mine.run() }
    const hidden = () => { if (document.hidden) void mine.run() }
    const timer = setInterval(now, EVERY)
    addEventListener('online', now)
    addEventListener('focus', now)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      clearInterval(timer)
      removeEventListener('online', now)
      removeEventListener('focus', now)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [])

  return { syncer, syncStatus }
}
