import { remembered } from '../data/remembered.ts'

/** Where you were, so the app opens there next time. */
export interface Open { course: string; note: string | null }

const placeOf = (at: Open) => `${at.course}/${at.note}`
const isRecord = (saved: unknown): saved is Record<string, unknown> => !!saved && typeof saved === 'object'

export const lastOpen = remembered('open', (saved) => (isRecord(saved) ? (saved as unknown as Open) : null))
const lines = remembered('places', (saved) => (isRecord(saved) ? (saved as Record<string, number>) : {}))

/** The line you were last on in a note. */
export const lastLine = (at: Open) => lines.get()[placeOf(at)] ?? 1
export const rememberLine = (at: Open, line: number) => lines.set({ ...lines.get(), [placeOf(at)]: line })
