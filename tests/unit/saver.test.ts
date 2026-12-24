import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ConflictError, Saver, type SaveState } from '../../src/web/data/saver.ts'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

function setup(save: (text: string, version: string) => Promise<string>) {
  const states: SaveState[] = []
  const saver = new Saver('v0', save, (s) => states.push(s))
  return { saver, states }
}

it('waits for a pause, then saves the latest text once', async () => {
  const save = vi.fn(async () => 'v1')
  const { saver, states } = setup(save)
  saver.edit('a')
  saver.edit('ab')
  await vi.advanceTimersByTimeAsync(1000)
  expect(save.mock.calls).toEqual([['ab', 'v0']])
  expect(states.at(-1)).toBe('saved')
})

it('saves during long unbroken typing', async () => {
  const save = vi.fn(async () => 'v1')
  const { saver } = setup(save)
  for (let i = 0; i < 40; i++) {
    saver.edit(`t${i}`)
    await vi.advanceTimersByTimeAsync(200)
  }
  expect(save).toHaveBeenCalled()
})

it('saves edits made while a save is running, using the new version', async () => {
  let finish!: (v: string) => void
  const save = vi.fn()
    .mockImplementationOnce(() => new Promise<string>((r) => (finish = r)))
    .mockResolvedValue('v2')
  const { saver } = setup(save)
  saver.edit('a')
  await vi.advanceTimersByTimeAsync(1000)
  saver.edit('b')
  const flushed = saver.flush()
  finish('v1')
  expect(await flushed).toBe(true)
  expect(save.mock.calls).toEqual([['a', 'v0'], ['b', 'v1']])
})

it('keeps retrying after a failure without losing text', async () => {
  const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue('v1')
  const { saver, states } = setup(save)
  saver.edit('a')
  expect(await saver.flush()).toBe(false)
  expect(states.at(-1)).toBe('error')
  await vi.advanceTimersByTimeAsync(5000)
  expect(states.at(-1)).toBe('saved')
  expect(saver.dirty).toBe(false)
})

it('stops on a conflict until it is resolved', async () => {
  const save = vi.fn().mockRejectedValueOnce(new ConflictError({ text: 'theirs', version: 'v9' })).mockResolvedValue('v10')
  const { saver, states } = setup(save)
  saver.edit('mine')
  await saver.flush()
  expect(states.at(-1)).toBe('conflict')
  saver.edit('mine more')
  await vi.advanceTimersByTimeAsync(20000)
  expect(save).toHaveBeenCalledTimes(1)
  expect(saver.conflict?.text).toBe('theirs')
  saver.resolved('v9')
  saver.edit('mine more')
  expect(await saver.flush()).toBe(true)
  expect(save).toHaveBeenLastCalledWith('mine more', 'v9')
})
