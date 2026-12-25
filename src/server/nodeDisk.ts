import { mkdir, readdir, readFile, rename, rm, stat, unlink, writeFile } from 'node:fs/promises'
import type { Disk } from '../store/disk.ts'

export const nodeDisk: Disk = {
  makeDir: async (path) => void (await mkdir(path)),
  ensureDir: async (path) => void (await mkdir(path, { recursive: true })),
  list: async (path) => (await readdir(path, { withFileTypes: true }))
    .filter((e) => e.isDirectory() || e.isFile())
    .map((e) => ({ name: e.name, dir: e.isDirectory() })),
  read: async (path) => new Uint8Array(await readFile(path)),
  write: (path, data, options) => writeFile(path, data, { flush: true, flag: options?.mustBeNew ? 'wx' : 'w' }),
  move: rename,
  remove: unlink,
  removeAll: (path) => rm(path, { recursive: true }),
  exists: (path) => stat(path).then(() => true, () => false),
}
