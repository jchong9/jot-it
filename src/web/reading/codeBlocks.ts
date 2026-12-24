import type { ComponentType } from 'react'
import { Diagram } from './Diagram.tsx'

/** Code blocks that are drawn instead of shown as code, by the word after ```. To add one, list it here. */
export const CODE_BLOCKS: Record<string, ComponentType<{ source: string }>> = {
  mermaid: Diagram,
}

/** What draws a block with these class names, such as "language-mermaid". */
export function codeBlockFor(classNames: unknown) {
  const names = Array.isArray(classNames) ? classNames.map(String) : []
  const language = names.find((n) => n.startsWith('language-'))?.slice('language-'.length)
  return language !== undefined && Object.hasOwn(CODE_BLOCKS, language) ? CODE_BLOCKS[language] : undefined
}
