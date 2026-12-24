import { courseDataMerge } from './courseData.ts'

export type Bytes = Uint8Array<ArrayBuffer>

export const encode = (text: string): Bytes => new TextEncoder().encode(text)
export const decode = (bytes: Bytes) => new TextDecoder().decode(bytes)

/** The same fingerprint Git uses for a file, so local and synced copies compare directly. */
export async function fingerprint(bytes: Bytes): Promise<string> {
  const header = encode(`blob ${bytes.length}\0`)
  const all = new Uint8Array(header.length + bytes.length)
  all.set(header)
  all.set(bytes, header.length)
  const digest = await crypto.subtle.digest('SHA-1', all)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

export const IMAGE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
}

/** Null when a name is fine, otherwise what is wrong with it. */
export function nameProblem(name: string): string | null {
  if (!name.trim()) return 'Enter a name.'
  if (name.length > 100) return 'Use a name under 100 characters.'
  if (name.startsWith('.') || /[/\\:\x00-\x1f\x7f]/.test(name)) return 'Names can’t start with a dot or contain / \\ or :'
  return null
}

/** Files that belong to the notes. Anything else in the folder or repository is left alone. */
export function isNotesFile(path: string): boolean {
  if (path === 'markup.json') return true
  const parts = path.split('/')
  if (parts.some((p) => p !== p.trim().normalize('NFC') || nameProblem(p.replace(/\.md$/, '')))) return false
  if (parts.length === 2) return parts[1]!.endsWith('.md') || courseDataMerge(path) !== undefined
  return parts.length === 3 && parts[1] === 'images' && (parts[2]!.split('.').at(-1)! in IMAGE_TYPES)
}
