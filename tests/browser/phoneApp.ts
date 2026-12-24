import { type BrowserContext, test as base } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join, normalize } from 'node:path'
import { FakeGitHub } from '../fakeGitHub.ts'

const TYPES: Record<string, string> = {
  html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json',
}

/** The built phone app on a web address of its own, and an imitation GitHub. */
export const test = base.extend<{ hub: FakeGitHub; phoneUrl: string; useHub: (context: BrowserContext) => Promise<void> }>({
  hub: async ({}, use) => use(new FakeGitHub()),
  phoneUrl: async ({}, use) => {
    const server = createServer(async (req, res) => {
      const path = normalize(new URL(req.url!, 'http://x').pathname.replace('/note-organizer/', '/')).replace(/\/$/, '/index.html')
      try {
        const data = await readFile(join('dist/phone', path))
        res.writeHead(200, { 'content-type': TYPES[path.split('.').at(-1)!] ?? 'application/octet-stream' }).end(data)
      } catch {
        res.writeHead(404).end()
      }
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    await use(`http://localhost:${(server.address() as AddressInfo).port}/note-organizer/`)
    server.closeAllConnections()
    server.close()
  },
  useHub: async ({ hub }, use) => use(async (context) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    await context.route('https://api.github.com/**', async (route) => {
      const request = route.request()
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-github-api-version' } })
      if (hub.offline) return route.abort()
      const response = await hub.fetch(request.url(), { method: request.method(), headers: request.headers(), body: request.postData() })
      await route.fulfill({ status: response.status, headers: { ...cors, 'content-type': response.headers.get('content-type') ?? '' }, body: Buffer.from(await response.arrayBuffer()) })
    })
  }),
})
