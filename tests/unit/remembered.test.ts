import { beforeEach, expect, test, vi } from 'vitest'
import { remembered, rememberedSwitch } from '../../src/web/data/remembered.ts'

const saved = new Map<string, string>()
beforeEach(() => {
  saved.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value), removeItem: (key: string) => saved.delete(key),
  })
})

test('reads what earlier versions saved', () => {
  const look = remembered('look', (value) => (value === 'dark' ? 'dark' : 'auto'))
  const hints = rememberedSwitch('hints', false)
  const mentions = rememberedSwitch('map-mentions', true)
  expect([look.get(), hints.get(), mentions.get()]).toEqual(['auto', false, true])
  saved.set('note-organizer:look', 'dark').set('note-organizer:hints', 'on').set('note-organizer:map-mentions', 'off')
  expect([look.get(), hints.get(), mentions.get()]).toEqual(['dark', true, false])
})

test('keeps words as they are, because look.js reads one before the app starts', () => {
  remembered('look', String).set('dark')
  expect(saved.get('note-organizer:look')).toBe('dark')
})

test('a damaged value is left to the reader, and clearing forgets it', () => {
  const list = remembered('list', (value) => (Array.isArray(value) ? value : []))
  saved.set('note-organizer:list', '["a"')
  expect(list.get()).toEqual([])
  list.set(['a'])
  expect(list.get()).toEqual(['a'])
  list.clear()
  expect(saved.size).toBe(0)
})
