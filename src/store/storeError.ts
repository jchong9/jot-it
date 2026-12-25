export interface NoteContent { text: string; version: string }

type Code = 'invalid' | 'missing' | 'exists' | 'conflict'

/** Something the person using the app should hear about. */
export class StoreError extends Error {
  code: Code
  current?: NoteContent
  constructor(code: Code, message: string, current?: NoteContent) {
    super(message)
    this.code = code
    this.current = current
  }
}
