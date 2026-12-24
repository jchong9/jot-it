import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { expect, test } from 'vitest'

const src = resolve(import.meta.dirname, '../../src')
const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f))
/** Every file, with the files it uses. Types alone are left out of `runs`, as they are gone once built. */
const uses = new Map(files.map((file) => {
  const found = [...readFileSync(join(src, file), 'utf8').matchAll(/^import (type )?(?:[^'\n]* from )?'(\.[^']+\.tsx?)'|import\('(\.[^']+)'\)/gm)]
    .map((m) => ({ path: relative(src, resolve(src, dirname(file), m[2] ?? m[3]!)), type: !!m[1], later: !!m[3] }))
  return [file, { all: found.map((f) => f.path), runs: found.filter((f) => !f.type && !f.later).map((f) => f.path) }]
}))

/** What each part may use, besides itself. Longer names win. */
const MAY_USE: Record<string, string[]> = {
  'core/parse': [],
  'core/sync': [],
  'core/study': ['core/parse', 'core/sync'],
  'core/edit': ['core/parse', 'core/study'],
  store: ['core'],
  server: ['core', 'store'],
  'web/data': ['core', 'store'],
  'web/editor': ['core'],
  'web/inserts': ['core', 'web/editor'],
  'web/reading': ['core'],
  'web/state': ['core', 'web/data', 'web/editor', 'web/dialogs'],
}
const within = (file: string, part: string) => file.startsWith(`${part}/`)

test.each(Object.entries(MAY_USE))('%s only uses what it should', (part, others) => {
  const own = files.filter((f) => within(f, part))
  expect(own).not.toEqual([])
  const wrong = own.flatMap((f) => uses.get(f)!.all.filter((u) => ![part, ...others].some((o) => within(u, o))).map((u) => `${f} uses ${u}`))
  expect(wrong).toEqual([])
})

test('no files need each other in a circle', () => {
  const done = new Set<string>()
  const visit = (file: string, path: string[]): string[] => {
    if (path.includes(file)) return [[...path.slice(path.indexOf(file)), file].join(' > ')]
    if (done.has(file)) return []
    const found = (uses.get(file)?.runs ?? []).flatMap((next) => visit(next, [...path, file]))
    done.add(file)
    return found
  }
  expect(files.flatMap((f) => visit(f, []))).toEqual([])
})
