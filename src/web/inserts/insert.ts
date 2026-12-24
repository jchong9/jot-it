import type { EditorView } from '@codemirror/view'
import type { Markup } from '../../core/parse/markup.ts'
import type { Table } from '../../core/parse/tables.ts'
import { insertBlock } from '../editor/commands.ts'

/** What an insert can use to do its work. */
export interface InsertTools {
  view: EditorView
  /** The user's own markers. */
  markup: Markup
  /** Opens the grid for a table that is already in the note. */
  editTable: (table: Table) => void
  addImages: (files: File[]) => void
}

interface Listed { name: string; detail: string }
/** Something in the Insert menu. One with `accept` asks for a file of that type first. */
export type Insert = Listed & (
  | { accept?: undefined; run: (tools: InsertTools) => void }
  | { accept: string; run: (tools: InsertTools, file: File) => void }
)

interface TextInsert extends Listed {
  /** `unfinished` is the user's own marker, so blanks show up as unfinished thoughts. */
  text: (unfinished: string, definition: string) => string
  /** The part to select, ready to be typed over. */
  select: string
}

/** An insert that writes some text below the cursor. */
export const textInsert = ({ text, select, ...listed }: TextInsert): Insert => ({
  ...listed,
  run: ({ view, markup }) => insertBlock(view, text(markup.unfinished[0] ?? '…', markup.definition), select),
})
