import { decode, encode, fingerprint } from '../../core/sync/files.ts'
import { api } from './api.ts'

/** Rewrites a course's saved data. Syncing may change it in between; the second try starts from its version. */
export async function changeFile(path: string, change: (old: string | null) => string): Promise<string> {
  const attempt = async () => {
    const old = await api.readFile(path).catch((e: { code?: string }) => { if (e.code !== 'missing') throw e; return null })
    const text = change(old && decode(old))
    await api.writeFile(path, encode(text), old && (await fingerprint(old)))
    return text
  }
  return attempt().catch((e: { code?: string }) => { if (e.code !== 'conflict') throw e; return attempt() })
}
