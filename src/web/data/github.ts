import { type Bytes, decode, encode } from '../../core/sync/files.ts'
import { type Change, type RemoteFiles, RemoteMoved } from '../../core/sync/sync.ts'

export interface GitHubSettings { repo: string; token: string; branch: string }

export class SyncProblem extends Error {
  offline: boolean
  constructor(message: string, offline = false) {
    super(message)
    this.offline = offline
  }
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>

function request(settings: { repo: string; token: string }, fetcher: Fetch) {
  return async (path: string, method = 'GET', body?: unknown, accept = 'application/vnd.github+json') => {
    let response: Response
    try {
      response = await fetcher(`https://api.github.com/repos/${settings.repo}${path}`, {
        method,
        cache: 'no-store', // GitHub's answers may otherwise be a minute old
        headers: { accept, authorization: `Bearer ${settings.token}`, 'x-github-api-version': '2022-11-28' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch {
      throw new SyncProblem('Can’t reach GitHub. Your notes are saved on this device and will sync later.', true)
    }
    if (response.status === 401) throw new SyncProblem('GitHub didn’t accept the access token. It may have expired. Create a new one and connect again.')
    if (response.status === 429 || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')) {
      throw new SyncProblem('GitHub is asking for a pause. Syncing will resume within an hour.')
    }
    if (response.status === 403) throw new SyncProblem('The access token can’t change this repository. Give it “Contents: Read and write”.')
    if (response.status >= 500) throw new SyncProblem('GitHub is having trouble. Syncing will try again.', true)
    return response
  }
}

/** Checks the repository before any notes are sent to it. */
export async function connectGitHub(repo: string, token: string, fetcher: Fetch = (u, i) => fetch(u, i)): Promise<GitHubSettings> {
  const name = repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/(?:\.git)?\/?$/, '')
  if (!/^[\w.-]+\/[\w.-]+$/.test(name)) throw new SyncProblem('Enter the repository as owner/name, such as sam/my-notes.')
  if (!token.trim()) throw new SyncProblem('Enter the access token.')
  const response = await request({ repo: name, token: token.trim() }, fetcher)('')
  if (!response.ok) throw new SyncProblem('GitHub can’t find that repository. Check the name, and that the token has access to it.')
  const info = await response.json()
  if (!info.private) throw new SyncProblem('That repository is public, so anyone could read your notes. Make it private, then connect.')
  return { repo: name, token: token.trim(), branch: info.default_branch }
}

export function gitHubFiles(settings: GitHubSettings, fetcher: Fetch = (u, i) => fetch(u, i)): RemoteFiles {
  const call = request(settings, fetcher)
  const branch = encodeURIComponent(settings.branch)
  let known: { head: string; tree: string; files: Record<string, string> } | null = null

  const ok = async (response: Response) => {
    if (response.ok) return response.json()
    throw new SyncProblem(`GitHub couldn’t sync (${response.status}). Nothing was lost. Syncing will try again.`)
  }

  return {
    async list() {
      const response = await call(`/commits/${branch}`)
      if (response.status === 409) return { head: null, files: {} } // a brand-new, empty repository
      if (response.status === 404) throw new SyncProblem('GitHub can’t find that repository. Check that it still exists and the token has access to it.')
      const { sha: head, commit } = await ok(response)
      let current = known
      if (current?.head !== head) {
        const { tree, truncated } = await ok(await call(`/git/trees/${commit.tree.sha}?recursive=1`))
        if (truncated) throw new SyncProblem('This repository has too many files to sync.')
        const files = tree.filter((e: { type: string }) => e.type === 'blob').map((e: { path: string; sha: string }) => [e.path, e.sha])
        current = known = { head: head as string, tree: commit.tree.sha, files: Object.fromEntries(files) }
      }
      return { head, files: { ...current!.files } }
    },

    async read(sha) {
      const response = await call(`/git/blobs/${sha}`, 'GET', undefined, 'application/vnd.github.raw+json')
      if (response.status === 404) return null
      if (!response.ok) throw new SyncProblem(`GitHub couldn’t send a file (${response.status}).`)
      return new Uint8Array(await response.arrayBuffer())
    },

    async push(head, changes) {
      if (head === null) {
        await ok(await call('/contents/README.md', 'PUT', {
          message: 'Start notes', content: base64(encode('# Notes\n\nSynced by Jot It.\n')),
        }))
        throw new RemoteMoved() // now there is something to build on
      }
      const tree = []
      for (const { path, data } of changes) tree.push({ path, mode: '100644', type: 'blob', ...(await content(path, data)) })
      const { sha: newTree } = await ok(await call('/git/trees', 'POST', { base_tree: known!.tree, tree }))
      const { sha: commit } = await ok(await call('/git/commits', 'POST', {
        message: describe(changes), tree: newTree, parents: [head],
      }))
      // Never forced: if another device got there first, GitHub refuses and we combine again.
      const moved = await call(`/git/refs/heads/${branch}`, 'PATCH', { sha: commit, force: false })
      if (moved.status === 409 || moved.status === 422) throw new RemoteMoved()
      await ok(moved)
    },
  }

  async function content(path: string, data: Bytes | null) {
    if (!data) return { sha: null }
    if (/\.(?:md|json)$/.test(path)) return { content: decode(data) }
    return { sha: (await ok(await call('/git/blobs', 'POST', { content: base64(data), encoding: 'base64' }))).sha }
  }
}

function describe(changes: Change[]) {
  return changes.length === 1 ? `Update ${changes[0]!.path}` : `Update ${changes.length} files`
}

function base64(bytes: Bytes) {
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}
