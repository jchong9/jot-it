import { type Block, parseBlocks } from './blocks.ts'
import { indentOf } from './lines.ts'
import { literal, type Markup, splitDefinition } from './markup.ts'

/** A term with a definition. Defining a term is what makes it a concept. */
export interface Concept {
  name: string
  meaning: string
  /** 1-based line of the definition */
  line: number
}

/** A concept and the note it is in; null means the open note. */
export interface PlacedConcept extends Concept { note: string | null }

export function findConcepts(text: string, markup: Markup, blocks: Block[] = parseBlocks(text, markup)): Concept[] {
  const lines = text.split('\n')
  return blocks.filter((b) => b.kind === 'definition').flatMap((block) => {
    const { term, meaning } = splitDefinition(lines[block.line - 1]!, markup)!
    const name = plainName(term, markup)
    if (!name) return []
    const parts = block.parts.map((n) => lines[n - 1]!.trimEnd())
    const margin = Math.min(...parts.map((p) => indentOf(p).length))
    return [{ name, meaning: [meaning, ...parts.map((p) => p.slice(margin))].filter(Boolean).join('\n'), line: block.line }]
  })
}

/** Without link brackets, bold, italics or code marks. */
export function plainName(term: string, markup: Markup): string {
  return term.replaceAll(markup.linkOpen, '').replaceAll(markup.linkClose, '').replace(/\*\*|__|`/g, '').replace(/^[*_](.+)[*_]$/, '$1').trim()
}

const AKA = /^(?:a\.?k\.?a\.?|also (?:called|known as))\s+/i

export interface Names {
  long: string
  short: string | null
  /** Every name but the long one. */
  others: string[]
}

/** Reads the names in "Binary search tree (BST)", "BST (binary search tree)" and "Hash table (aka hash map, dictionary)". */
export function splitName(name: string): Names {
  const alone = { long: name.trim(), short: null, others: [] }
  const [, before = '', inside = ''] = /^(.+?)\s*\(([^()]+)\)$/.exec(name.trim()) ?? []
  const items = inside.split(',').map((i) => i.trim()).filter(Boolean)
  const from = items.findIndex((i) => AKA.test(i))
  const aliases = from < 0 ? [] : items.slice(from).map((i) => i.replace(AKA, '')).filter(Boolean)
  const plain = from < 0 ? items : items.slice(0, from)
  if (plain.length > 1 || !(plain.length + aliases.length)) return alone
  let long = before
  let short: string | null = null
  if (plain.length) {
    const swapped = before.length < plain[0]!.length
    if (swapped) long = plain[0]!
    // "Stack (data structure)" and "Kernel (OS)" say more about the name. They aren't names for it.
    if (!isShortFor(swapped ? before : plain[0]!, long)) return alone
    short = singular(swapped ? before : plain[0]!)
  }
  return { long, short: short ?? aliases.find((a) => isShortFor(a, long)) ?? null, others: [...new Set([...(short === null ? [] : [short]), ...aliases])] }
}

/** The long name, with the short one if there is one. */
export function displayName(name: string): string {
  const { long, short } = splitName(name)
  return short === null ? long : `${long} (${short})`
}

const singular = (short: string) => short.replace(/(?<=\p{Lu}\p{N}*)s$/u, '')

/** Whether the letters of `short` appear in order in `long`, starting with a word: BST, DB, IPv4, XOR. */
export function isShortFor(short: string, long: string): boolean {
  if (!/^[\p{L}\p{N}][\p{L}\p{N}./&+-]{1,9}$/u.test(short) || short.length >= long.length) return false
  const letters = [...singular(short).toLowerCase()].filter((c) => /\p{L}/u.test(c)).map(literal)
  if (letters.length < 2) return false
  // X stands for "ex" in XML, and for "cross" in XSS.
  return new RegExp(`(?<!\\p{L})${letters.join('.*')}`, 'u').test(long.toLowerCase().replace(/(?<!\p{L})(?:ex|cross)/gu, 'x'))
}

/** The concept whose initials a capitalized name such as BST spells, if it has no short name yet. */
export function longFor<C extends { name: string }>(short: string, concepts: Iterable<C>): C | undefined {
  if (!/^\p{Lu}[\p{L}\p{N}./&+-]*\p{Lu}[\p{L}\p{N}]*$/u.test(short)) return undefined
  const wanted = singular(short).toLowerCase()
  const initials = (name: string) => (name.match(/(?<!\p{L})\p{L}/gu) ?? []).join('').toLowerCase()
  const small = /\b(?:a|an|and|by|for|in|of|on|or|the|to|with)\b/gi
  return [...concepts].find(({ name }) => {
    const { long, short } = splitName(name)
    return short === null && !/[()]/.test(long) && (initials(long) === wanted || initials(long.replace(small, '')) === wanted)
  })
}

/** Finds a concept's key from any of its names. The first concept to use a name keeps it. */
export function keysFor(concepts: Iterable<{ name: string }>): (name: string) => string {
  const main = new Map<string, string>()
  const find = (key: string): string => (main.has(key) ? find(main.get(key)!) : key)
  for (const { name } of concepts) {
    const key = conceptKey(name)
    // Two concepts naming each other are one concept, not a circle.
    for (const other of splitName(name).others.map(conceptKey)) if (!main.has(other) && find(key) !== other) main.set(other, key)
  }
  return (name) => find(conceptKey(name))
}

/** Of one concept's definitions, the name to show: its main one, with the most other names. */
export const bestName = (names: string[], key: string): string =>
  names.filter((n) => conceptKey(n) === key).sort((a, b) => splitName(b).others.length - splitName(a).others.length)[0] ?? names[0]!

/** Names with the same key are the same concept: capitals, spacing, simple plurals and other names in brackets don't matter. */
export function conceptKey(name: string): string {
  const key = singular(splitName(name.normalize('NFC')).long).toLowerCase().replace(/\s+/g, ' ').trim()
  if (/[^aeiou\s]ies$/.test(key) && key.length > 4) return `${key.slice(0, -3)}y`
  // "caches" could come from "cach" or "cache", so both end up the same.
  if (/(?:x|ch|sh|ss|zz)es?$/.test(key) && key.length > 3) return key.replace(/es?$/, '')
  if (key.length > 3 && /[^sui]s$/.test(key)) return key.slice(0, -1)
  return key
}
