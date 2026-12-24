import type { Connection } from './map.ts'

export interface Step { from: string; to: string; connection: Connection }

/** A step costs far more than how it was made, so links only decide between equally short chains. */
const STEP = 1000
const MENTIONED = 1

/** The shortest way from one concept to another, preferring links you made. Null when nothing joins them. */
export function findChain(connections: Connection[], from: string, to: string): Step[] | null {
  const next = new Map<string, Step[]>()
  const add = (step: Step) => next.set(step.from, [...(next.get(step.from) ?? []), step])
  for (const connection of connections) {
    add({ from: connection.a, to: connection.b, connection })
    add({ from: connection.b, to: connection.a, connection })
  }
  /** The cheapest way found so far to each concept, and the step that gets there. */
  const best = new Map<string, { cost: number; step: Step | null }>([[from, { cost: 0, step: null }]])
  const waiting = new Set([from])
  while (waiting.size) {
    const here = [...waiting].reduce((a, b) => (best.get(b)!.cost < best.get(a)!.cost ? b : a))
    if (here === to) break
    waiting.delete(here)
    for (const step of next.get(here) ?? []) {
      const cost = best.get(here)!.cost + STEP + (step.connection.kind === 'mentioned' ? MENTIONED : 0)
      if (cost >= (best.get(step.to)?.cost ?? Infinity)) continue
      best.set(step.to, { cost, step })
      waiting.add(step.to)
    }
  }
  if (!best.has(to)) return null
  const chain: Step[] = []
  for (let step = best.get(to)!.step; step; step = best.get(step.from)!.step) chain.unshift(step)
  return chain
}
