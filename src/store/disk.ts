/** The few file operations the note store needs, so it can run on a computer or inside a phone's browser. */
export interface Disk {
  /** Fails with code EEXIST if it is already there. */
  makeDir(path: string): Promise<void>
  ensureDir(path: string): Promise<void>
  list(path: string): Promise<{ name: string; dir: boolean }[]>
  /** Fails with code ENOENT if it is missing. */
  read(path: string): Promise<Uint8Array<ArrayBuffer>>
  write(path: string, data: Uint8Array<ArrayBuffer>, options?: { mustBeNew?: boolean }): Promise<void>
  /** Files and folders. Replaces a file already at the destination. */
  move(from: string, to: string): Promise<void>
  remove(path: string): Promise<void>
  /** A file, or a folder with everything in it. */
  removeAll(path: string): Promise<void>
  exists(path: string): Promise<boolean>
}

export const joinPath = (...parts: string[]) => parts.filter(Boolean).join('/')
export const parentPath = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')))
