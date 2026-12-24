import { conceptKey, splitName } from './concepts.ts'
import { hideCode, linkName, literal, type Markup, markLine } from './markup.ts'

/** Finds the concepts a line links to or names, and where. Whole words only, preferring the longest name. */
export function nameFinder(names: string[], keyOf: (name: string) => string, markup: Markup) {
  /** Every name as it was written, short ones too. */
  const written = new Map<string, string>()
  for (const name of names) {
    const { long, others } = splitName(name)
    for (const n of [long, ...others]) if (!written.has(conceptKey(n))) written.set(conceptKey(n), n)
  }
  const forms = [...written.keys()].filter((k) => k.length > 1 && /\p{L}/u.test(k)).sort((a, b) => b.length - a.length).map((key) => {
    const spaced = (t: string) => literal(t).replaceAll(' ', '\\s+')
    if (/[^aeiou\s]y$/.test(key)) return `${spaced(key.slice(0, -1))}(?:y|ies)`
    return spaced(key) + (/(?:x|ch|sh|ss|zz)$/.test(key) ? '(?:es?)?' : 's?')
  })
  const pattern = forms.length ? new RegExp(`(?<![\\p{L}\\p{N}_])(?:${forms.join('|')})(?![\\p{L}\\p{N}_])`, 'giu') : null

  return (line: string) => {
    const found = new Map<string, { name: string; linked: boolean; spots: [number, number][] }>()
    let rest = hideCode(line)
    for (const m of markLine(line, markup)) {
      if (m.type !== 'link') continue
      const name = linkName(line.slice(m.from, m.to), markup).trim()
      const key = keyOf(name)
      if (key) found.set(key, { name, linked: true, spots: [...(found.get(key)?.spots ?? []), [m.from, m.to]] })
      rest = rest.slice(0, m.from) + '\0'.repeat(m.to - m.from) + rest.slice(m.to)
    }
    if (pattern) for (const { 0: text, index } of rest.matchAll(pattern)) {
      const name = written.get(conceptKey(text))
      // OR and SET are concepts in some courses, "or" and "set" are just words. "bst" can't be one.
      if (!name || (name.length < 5 && name === name.toUpperCase() && /[AEIOUY]/.test(name) && !text.startsWith(name))) continue
      const key = keyOf(text)
      if (!found.has(key)) found.set(key, { name, linked: false, spots: [] })
      found.get(key)!.spots.push([index, index + text.length])
    }
    return found
  }
}
