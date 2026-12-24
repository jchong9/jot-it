/** How a card went the last time. */
export interface Result { got: boolean; /** When, as an ISO date */ at: string }
export type Results = Record<string, Result>

/** Results are saved for each course as practice.json, and synced. */
export function readResults(text: string | null): Results {
  try {
    const { results } = JSON.parse(text ?? '{}')
    return Object.fromEntries(Object.entries((results ?? {}) as Record<string, Partial<Result> | null>).flatMap(([id, r]) =>
      (typeof r?.got === 'boolean' && typeof r.at === 'string' && !Number.isNaN(Date.parse(r.at)) ? [[id, { got: r.got, at: r.at }]] : [])))
  } catch {
    return {} // the worst case is that every card is new again
  }
}

/** Always in the same order, so two devices with the same results have the same file. */
export const writeResults = (results: Results) =>
  `${JSON.stringify({ results: Object.fromEntries(Object.entries(results).sort(([a], [b]) => (a < b ? -1 : 1))) }, null, 1)}\n`

/** Keeps the latest result for each card. */
export function mergeResults(a: Results, b: Results): Results {
  const out = { ...a }
  for (const [id, r] of Object.entries(b)) {
    const old = out[id]
    if (!old || r.at > old.at || (r.at === old.at && !r.got)) out[id] = r
  }
  return out
}
