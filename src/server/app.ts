import { type Context, Hono } from 'hono'
import { IMAGE_TYPES } from '../core/sync/files.ts'
import { type NoteStore, StoreError } from '../store/store.ts'

const STATUS = { invalid: 400, missing: 404, exists: 409, conflict: 409 } as const
const LOCAL = new Set(['localhost', '127.0.0.1'])

export function createApp(store: NoteStore) {
  const app = new Hono().basePath('/api')

  // Other websites open in the same browser must not reach these notes.
  app.use(async (c, next) => {
    const host = c.req.header('host') ?? ''
    const origin = c.req.header('origin')
    if (!LOCAL.has(host.replace(/:\d+$/, '')) || (origin && origin !== `http://${host}`)) {
      return c.json({ code: 'forbidden', message: 'Only this app can open these notes.' }, 403)
    }
    // These types make a browser ask permission first when another site sends them.
    if (c.req.method !== 'GET' && !/^application\/(?:json|octet-stream)/.test(c.req.header('content-type') ?? '')) {
      return c.json({ code: 'invalid', message: 'Expected JSON.' }, 415)
    }
    await next()
  })

  app.onError((e, c) => {
    if (e instanceof StoreError) {
      return c.json({ code: e.code, message: e.message, current: e.current }, STATUS[e.code])
    }
    console.error(e)
    return c.json({ code: 'failed', message: 'The app couldn’t read or write that file.' }, 500)
  })

  app.get('/markup', async (c) => c.json(await store.readMarkup()))
  app.put('/markup', async (c) => c.json(await store.saveMarkup(await body(c))))

  app.get('/files', async (c) => c.json(await store.files()))
  app.get('/file', async (c) => {
    const path = c.req.query('path') ?? ''
    const type = IMAGE_TYPES[path.split('.').at(-1)!] ?? 'text/plain; charset=utf-8'
    return c.body(await store.readFile(path), 200, { 'content-type': type, 'x-content-type-options': 'nosniff' })
  })
  app.put('/file', async (c) => {
    await store.writeFile(c.req.query('path') ?? '', new Uint8Array(await c.req.arrayBuffer()), c.req.query('expected') ?? null)
    return c.json({})
  })
  app.delete('/file', async (c) => {
    await store.removeFile(c.req.query('path') ?? '', c.req.query('expected') ?? '')
    return c.json({})
  })
  app.get('/sync-state', async (c) => c.json(await store.readSyncState()))
  app.put('/sync-state', async (c) => {
    await store.saveSyncState((await body(c)) as Record<string, string>)
    return c.json({})
  })

  app.get('/courses', async (c) => c.json(await store.listCourses()))
  app.post('/courses', async (c) => {
    await store.createCourse(await field(c, 'name'))
    return c.json({}, 201)
  })
  app.patch('/courses/:course', async (c) => {
    await store.renameCourse(c.req.param('course'), await field(c, 'name'))
    return c.json({})
  })
  app.delete('/courses/:course', async (c) => {
    return c.json(await store.deleteCourse(c.req.param('course')))
  })
  app.post('/courses/:course/notes', async (c) => {
    await store.createNote(c.req.param('course'), await field(c, 'name'))
    return c.json({}, 201)
  })
  app.get('/courses/:course/notes/:note', async (c) =>
    c.json(await store.readNote(c.req.param('course'), c.req.param('note'))))
  app.put('/courses/:course/notes/:note', async (c) => {
    const text = await field(c, 'text')
    const version = await field(c, 'version')
    const { keepPrevious } = await body(c)
    return c.json(await store.saveNote(c.req.param('course'), c.req.param('note'), text, version, keepPrevious === true))
  })
  app.patch('/courses/:course/notes/:note', async (c) => {
    await store.renameNote(c.req.param('course'), c.req.param('note'), await field(c, 'name'))
    return c.json({})
  })
  app.delete('/courses/:course/notes/:note', async (c) => {
    return c.json(await store.deleteNote(c.req.param('course'), c.req.param('note')))
  })
  app.post('/restore', async (c) => {
    return c.json(await store.restore(await field(c, 'item')))
  })
  app.get('/trash', async (c) => c.json(await store.listTrash()))
  app.delete('/trash', async (c) => {
    const { items } = await body(c)
    if (!Array.isArray(items) || !items.every((i) => typeof i === 'string')) throw new StoreError('invalid', 'Missing items.')
    await store.deleteForever(items)
    return c.json({})
  })
  return app
}

async function body(c: Context): Promise<Record<string, unknown>> {
  const value = await c.req.json().catch(() => null) // Hono caches the parsed body
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

async function field(c: Context, key: string): Promise<string> {
  const value = (await body(c))[key]
  if (typeof value !== 'string') throw new StoreError('invalid', `Missing ${key}.`)
  return value
}
