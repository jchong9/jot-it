// Keeps a complete copy of the app on the phone. Notes are stored separately and never pass through here.
const CACHE = 'note-organizer-__VERSION__'
const FILES = __FILES__

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))))
})
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('note-organizer-') && name !== CACHE) await caches.delete(name)
    await self.clients.claim()
  })())
})
self.addEventListener('message', (event) => { if (event.data === 'use now') self.skipWaiting() })
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    return (await cache.match(request.mode === 'navigate' ? './index.html' : request, { ignoreSearch: true })) ?? fetch(request)
  })())
})
