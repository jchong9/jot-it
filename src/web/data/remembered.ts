/** Kept from the app's first name, so nothing already saved is forgotten. */
const PREFIX = 'note-organizer:'

export interface Remembered<T> { get(): T; set(value: T): void; clear(): void }

/**
 * Something this device remembers between visits. `read` turns what was saved, which may be
 * missing, old or damaged, into a usable value.
 */
export function remembered<T>(name: string, read: (saved: unknown) => T): Remembered<T> {
  const key = PREFIX + name
  return {
    get() {
      const text = localStorage.getItem(key)
      if (text === null) return read(null)
      let saved: unknown = text // plain words are saved as they are
      try { saved = JSON.parse(text) } catch { /* a plain word */ }
      return read(saved)
    },
    set: (value) => localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value)),
    clear: () => localStorage.removeItem(key),
  }
}

/** On or off. Earlier versions saved those words. */
export const rememberedSwitch = (name: string, standard: boolean) =>
  remembered(name, (saved) => (saved === 'on' || saved === true ? true : saved === 'off' || saved === false ? false : standard))
