import { createHash } from 'node:crypto'

const sha = (kind: string, data: Uint8Array | string) => {
  const bytes = Buffer.from(data)
  return createHash('sha1').update(`${kind} ${bytes.length}\0`).update(bytes).digest('hex')
}

/** The parts of GitHub's API that syncing uses, in memory. */
export class FakeGitHub {
  isPrivate = true
  token = 'secret'
  offline = false
  head: string | null = null
  requests: string[] = []
  /** Runs just before a branch update, to imitate another device getting in first. */
  beforeUpdate: (() => Promise<void> | void) | null = null
  private blobs = new Map<string, Buffer>()
  private trees = new Map<string, Record<string, string>>()
  private commits = new Map<string, { tree: string; parent: string | null }>()

  get files(): Record<string, string> {
    if (!this.head) return {}
    const tree = this.trees.get(this.commits.get(this.head)!.tree)!
    return Object.fromEntries(Object.entries(tree).map(([p, s]) => [p, this.blobs.get(s)!.toString('utf8')]))
  }

  private blob(data: Buffer) {
    const id = sha('blob', data)
    this.blobs.set(id, data)
    return id
  }
  private tree(files: Record<string, string>) {
    const id = sha('tree', JSON.stringify(Object.entries(files).sort()))
    this.trees.set(id, files)
    return id
  }
  private commit(tree: string, parent: string | null) {
    const id = sha('commit', `${tree}${parent}${this.commits.size}`)
    this.commits.set(id, { tree, parent })
    return id
  }

  fetch = async (url: string, init: RequestInit): Promise<Response> => {
    if (this.offline) throw new TypeError('Failed to fetch')
    const json = (value: unknown, status = 200) => Response.json(value, { status })
    const headers = new Headers(init.headers)
    const method = init.method ?? 'GET'
    const path = decodeURIComponent(url.replace('https://api.github.com/repos/me/notes', '').split('?')[0]!)
    this.requests.push(`${method} ${path}`)
    if (headers.get('authorization') !== `Bearer ${this.token}`) return json({}, 401)
    if (!url.startsWith('https://api.github.com/repos/me/notes')) return json({}, 404)
    const body = init.body ? JSON.parse(String(init.body)) : null

    if (path === '') return json({ private: this.isPrivate, default_branch: 'main' })
    if (path === '/commits/main') {
      return this.head ? json({ sha: this.head, commit: { tree: { sha: this.commits.get(this.head)!.tree } } }) : json({}, 409)
    }
    if (path === '/contents/README.md' && method === 'PUT') {
      this.head = this.commit(this.tree({ 'README.md': this.blob(Buffer.from(body.content, 'base64')) }), null)
      return json({}, 201)
    }
    if (method === 'GET' && path.startsWith('/git/trees/')) {
      const files = this.trees.get(path.split('/').at(-1)!)
      return files ? json({ truncated: false, tree: Object.entries(files).map(([p, s]) => ({ path: p, sha: s, type: 'blob' })) }) : json({}, 404)
    }
    if (method === 'GET' && path.startsWith('/git/blobs/')) {
      const data = this.blobs.get(path.split('/').at(-1)!)
      return data ? new Response(new Uint8Array(data)) : json({}, 404)
    }
    if (path === '/git/blobs') return json({ sha: this.blob(Buffer.from(body.content, 'base64')) }, 201)
    if (path === '/git/trees') {
      const files = { ...this.trees.get(body.base_tree)! }
      for (const e of body.tree) {
        if (e.sha === null) {
          if (!files[e.path]) return json({ message: 'path not found' }, 422)
          delete files[e.path]
        } else files[e.path] = e.sha ?? this.blob(Buffer.from(e.content, 'utf8'))
      }
      return json({ sha: this.tree(files) }, 201)
    }
    if (path === '/git/commits') return json({ sha: this.commit(body.tree, body.parents[0]) }, 201)
    if (path === '/git/refs/heads/main' && method === 'PATCH') {
      const before = this.beforeUpdate
      this.beforeUpdate = null
      await before?.()
      if (this.commits.get(body.sha)!.parent !== this.head) return json({}, 422)
      this.head = body.sha
      return json({})
    }
    return json({ message: `Unhandled ${method} ${path}` }, 500)
  }
}
