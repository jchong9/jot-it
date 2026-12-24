import { newTable } from '../editor/tables.ts'
import { type Insert, textInsert } from './insert.ts'

/** The Insert menu, in order. To add something to it, add it here. */
export const INSERTS: Insert[] = [
  {
    name: 'Table', detail: 'Fill in a grid, such as array and linked list',
    run: ({ view, editTable }) => editTable(newTable(view)),
  },
  textInsert({ name: 'Code', detail: 'With colors for its language', text: () => '```python\n\n```', select: 'python' }),
  textInsert({
    name: 'Formula', detail: 'For one inside a sentence, write $O(n)$',
    text: () => '$$\nT(n) = 2T(n/2) + O(n)\n$$', select: 'T(n) = 2T(n/2) + O(n)',
  }),
  textInsert({
    name: 'Algorithm', detail: 'Idea, steps, cost and when to use it',
    text: (u, d) => [
      `Algorithm name ${d} what it does, in one sentence`,
      `- Idea: ${u}`, `- Steps:`, `  1. ${u}`, `- Why it works: ${u}`, `- Time: ${u}`, `- Space: ${u}`, `- Edge cases: ${u}`, `- Use it when: ${u}`,
    ].join('\n'),
    select: 'Algorithm name',
  }),
  textInsert({
    name: 'Tree or graph', detail: 'A diagram you type',
    text: () => '```mermaid\ngraph TD\n  8 --> 3\n  8 --> 10\n  3 --> 1\n  3 --> 6\n```', select: '8 --> 3',
  }),
  textInsert({
    name: 'State machine', detail: 'For automata and protocols',
    text: () => '```mermaid\nstateDiagram-v2\n  direction LR\n  [*] --> q0\n  q0 --> q1: a\n  q1 --> q1: b\n  q1 --> [*]\n```', select: 'q0 --> q1: a',
  }),
  {
    name: 'Image', detail: 'A photo or screenshot. You can also paste one into the note.', accept: 'image/*',
    run: ({ addImages }, file) => addImages([file]),
  },
]
