import { test as base } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export { expect } from '@playwright/test'

/** Gives each test its own app and throwaway notes folder, never your real notes. */
export const test = base.extend<{ notesDir: string }>({
  notesDir: async ({}, use) => {
    const dir = await mkdtemp(join(tmpdir(), 'notes-e2e-'))
    await use(dir)
    await rm(dir, { recursive: true, force: true })
  },
  baseURL: async ({ notesDir }, use, info) => {
    const port = 4400 + info.parallelIndex
    const server = spawn(process.execPath, ['src/server/main.ts'], {
      env: { ...process.env, PORT: String(port), NOTES_DIR: notesDir }, stdio: ['ignore', 'pipe', 'inherit'],
    })
    const exited = once(server, 'exit')
    await Promise.race([once(server.stdout, 'data'), exited.then(() => { throw new Error('The app did not start.') })])
    await use(`http://localhost:${port}`)
    server.kill()
    await exited
  },
})
