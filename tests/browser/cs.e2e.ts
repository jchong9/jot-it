import { expect, test } from './fixture.ts'
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const shots = process.env.SHOTS
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

test('code, math, tables, diagrams and images', async ({ page, notesDir }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await mkdir(join(notesDir, 'CS 240'))
  await writeFile(join(notesDir, 'CS 240', 'Notes.md'), [
    '# Lecture 1: Hashing (2026-12-23)', 'Hash table :: maps keys to values in $O(1)$', '- uses `dp[[0]]` and [[bucket]]s', '- see [[hash tables]]',
    '! Resize when the table is *full*', '? Why primes', 'Collisions ??? check the slides', 'plain', '',
    '```python', 'def f(x):  # TODO', '    return "a" + 1', '```', '', '| | Array |', '| --- | --- |', '| Lookup | $O(n)$ |', '',
    '```mermaid', 'graph TD', '  8 --> 3', '```', '', '```mermaid', 'graph TD', '  8 --', '```', '', '<img src=x onerror=alert(1)>',
  ].join('\n'))
  await page.goto('/')
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  await expect(note.locator('.code-keyword').first()).toHaveText('def')
  await expect(note.locator('.hl-gap')).toHaveText(['??? check the slides']) // not the TODO in code
  await expect(note.locator('.hl-link')).toHaveText(['[[bucket]]', '[[hash tables]]'])

  const read = page.locator('.reading')
  await page.getByRole('button', { name: 'Read', exact: true }).click()
  await expect(read.locator('.hl-definition')).toHaveText('Hash table')
  await expect(read.locator('.block-definition li')).toHaveCount(2)
  await expect(read.locator('.hl-key')).toHaveText('Resize when the table is full')
  await expect(read.locator('.hl-key em')).toHaveText('full')
  await expect(read.locator('.hl-question')).toHaveText('Why primes')
  await expect(read.locator('.hl-gap')).toHaveText('??? check the slides')
  await expect(read.locator('.katex')).toHaveCount(2)
  await expect(read.locator('.hljs-keyword').first()).toHaveText('def')
  await expect(read.locator('td').first()).toHaveText('Lookup')
  await expect(read.locator('.diagram svg')).toBeVisible()
  await expect(read.getByText('This diagram has a mistake')).toBeVisible()
  await expect(read.locator('.undefined')).toHaveText('bucket')
  await expect(read.locator('img')).toHaveCount(0) // HTML in notes never runs
  if (shots) await page.screenshot({ path: `${shots}/read.png` })
  await read.getByRole('button', { name: 'hash tables' }).click()
  await page.getByRole('button', { name: '1 Hashing' }).click()
  await page.getByRole('button', { name: 'Write', exact: true }).click()

  await note.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.getByRole('button', { name: 'Insert' }).click()
  if (shots) await page.screenshot({ path: `${shots}/insert.png` })
  await page.getByRole('button', { name: /^Algorithm/ }).click()
  await page.keyboard.type('Quicksort')
  await expect(note).toContainText('Quicksort :: what it does')
  await page.keyboard.press('ControlOrMeta+End')
  await page.getByRole('button', { name: 'Insert' }).click()
  await page.getByLabel(/^Image/).setInputFiles({ name: 'board.png', mimeType: 'image/png', buffer: PIXEL })
  await expect(note).toContainText('![describe this](images/')
  await page.keyboard.type('Whiteboard')
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
  const [image] = await readdir(join(notesDir, 'CS 240', 'images'))
  expect((await readFile(join(notesDir, 'CS 240', 'images', image!))).equals(PIXEL)).toBe(true)
  expect(await readFile(join(notesDir, 'CS 240', 'Notes.md'), 'utf8')).toContain(`![Whiteboard](images/${image})`)
  await page.getByRole('button', { name: 'Read', exact: true }).click()
  await expect(read.getByRole('img', { name: 'Whiteboard' })).toBeVisible()
  await expect(read.locator('.hl-definition')).toHaveText(['Hash table', 'Quicksort'])
  expect(errors).toEqual([])
})

test('edit a table as a grid', async ({ page, notesDir }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const file = join(notesDir, 'CS 240', 'Notes.md')
  await mkdir(join(notesDir, 'CS 240'))
  await writeFile(file, 'Above\n\n| | $|V|$ |\n| --- | --: |\n| [[Graph]] | ??? ask |\n\nBelow')
  await page.goto('/')
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  const grid = page.getByRole('dialog', { name: 'Table' })
  const saved = () => expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()

  // An existing table. The unescaped bars split its heading, as they would in any Markdown reader.
  await expect(note.locator('.table-preview')).toHaveCount(0)
  await note.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText('Above\n\n| | Size |\n| --- | --: |\n| [[Graph]] | ??? ask |\n\nBelow')
  await expect(note.locator('.table-preview th').last()).toHaveText('Size')
  await note.locator('.table-preview').click()
  await grid.getByLabel('Heading, column 2').fill('$|V|$')
  await grid.getByLabel('Row 1, column 2').focus()
  await page.keyboard.press('Enter') // past the last cell: a new row
  await expect(grid.getByLabel('Row 2, column 1')).toBeFocused()
  await page.keyboard.type('Tree')
  await page.keyboard.press('Enter')
  await grid.getByRole('button', { name: 'O(n log n)' }).click()
  await expect(grid.getByLabel('Row 2, column 2')).toHaveValue('$O(n \\log n)$')
  await grid.getByRole('button', { name: 'Add column' }).click()
  await page.keyboard.type('note')
  await grid.getByRole('button', { name: 'Remove column' }).click()
  if (shots) await page.screenshot({ path: `${shots}/grid.png` })
  await grid.getByRole('button', { name: 'Done' }).click()
  await expect(note.locator('.table-preview .katex')).toHaveCount(2)
  await saved()
  expect(await readFile(file, 'utf8')).toBe('Above\n\n| | $\\|V\\|$ |\n| --- | ---: |\n| [[Graph]] | ??? ask |\n| Tree | $O(n \\log n)$ |\n\nBelow'.replace('| |', '|  |'))
  if (shots) await page.screenshot({ path: `${shots}/table.png` })

  await page.getByRole('button', { name: 'Read', exact: true }).click()
  const read = page.locator('.reading')
  await expect(read.locator('th .katex-mathml annotation')).toHaveText('|V|')
  await expect(read.locator('td .hl-gap')).toHaveText('??? ask')
  await expect(read.locator('td .hl-link')).toHaveText('Graph')
  await page.getByRole('button', { name: 'Write', exact: true }).click()

  // The arrow keys still reach the text behind a table.
  await note.getByText('Below').click()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowLeft')
  await expect(note.locator('.table-preview')).toHaveCount(0)
  await expect(note).toContainText('| Tree |')
  await note.getByText('Above').click()

  // An empty new table leaves nothing behind; Escape keeps what was typed; deleting asks first.
  await page.getByRole('button', { name: 'Insert' }).click()
  await page.getByRole('button', { name: /^Table/ }).click()
  await grid.getByRole('button', { name: 'Done' }).click()
  await expect(note.locator('.table-preview')).toHaveCount(1)
  await page.getByRole('button', { name: 'Insert' }).click()
  await page.getByRole('button', { name: /^Table/ }).click()
  await page.keyboard.type('Kept')
  await page.keyboard.press('Escape')
  await expect(note.locator('.table-preview')).toHaveCount(2)
  await note.locator('.table-preview').first().click()
  await grid.getByRole('button', { name: 'Delete table' }).click()
  await grid.getByRole('button', { name: 'Really delete?' }).click()
  await expect(note.locator('.table-preview')).toHaveCount(1)
  await saved()
  expect(await readFile(file, 'utf8')).not.toContain('Kept')
  expect(errors).toEqual([])
})

test('long table cells show all their text', async ({ page, notesDir }) => {
  await mkdir(join(notesDir, 'CS'))
  await writeFile(join(notesDir, 'CS', 'Notes.md'), 'Above\n\n| | Array |\n| --- | --- |\n| Adding | has to move everything after it along by one place |\n')
  await page.goto('/')
  await page.locator('.table-preview').click()
  const cell = page.getByRole('dialog', { name: 'Table' }).getByLabel('Row 1, column 2')
  await expect(cell).toBeVisible()
  await expect.poll(() => cell.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1)
})
