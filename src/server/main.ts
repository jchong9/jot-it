import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { resolve } from 'node:path'
import { NoteStore } from '../store/store.ts'
import { createApp } from './app.ts'
import { nodeDisk } from './nodeDisk.ts'

const project = resolve(import.meta.dirname, '../..')
const port = Number(process.env.PORT ?? 4321)
const notes = resolve(process.env.NOTES_DIR ?? resolve(project, 'notes'))

const app = new Hono()
app.route('/', createApp(new NoteStore(nodeDisk, notes)))
app.use(serveStatic({ root: resolve(project, 'dist/computer') }))

serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => {
  console.log(`Jot It: http://localhost:${port}\nNotes are saved in ${notes}\nPress Ctrl+C to stop.`)
})
