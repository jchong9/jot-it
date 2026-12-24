import { useEffect, useState } from 'react'

/** Installs the phone version for offline use, and offers new versions without interrupting. */
export function UpdateNotice() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null)
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    void navigator.serviceWorker.register('./sw.js').then((registration) => {
      const check = () => { if (registration.waiting && navigator.serviceWorker.controller) setWaiting(registration.waiting) }
      check()
      registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', check))
      document.addEventListener('visibilitychange', () => { if (!document.hidden) void registration.update().catch(() => {}) })
    }).catch((e) => console.warn('Offline use is unavailable:', e))
  }, [])
  if (!waiting) return null
  return (
    <button
      className="update"
      onClick={() => {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
        waiting.postMessage('use now')
      }}
    >
      Update the app
    </button>
  )
}
