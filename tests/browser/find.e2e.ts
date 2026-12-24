import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixture.ts'

const errorsOf = (page: Page) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

test('search every course and come back to the results', async ({ page, notesDir }) => {
  const errors = errorsOf(page)
  await Promise.all(['CS 240', 'MATH 135'].map((c) => mkdir(join(notesDir, c))))
  await writeFile(join(notesDir, 'CS 240', 'Notes.md'), `# Lecture 1: Hashing\nHash table :: maps keys\n\n${'filler\n'.repeat(80)}\n- [[Hash table]]s need memory\n`)
  await writeFile(join(notesDir, 'MATH 135', 'Logic.md'), `${'words\n'.repeat(80)}\n\`\`\`\ntable[hash]\n\`\`\`\n`)
  await page.goto('/')
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  await note.click()
  await page.keyboard.type('Just typed about a hash table\n\n')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  const box = page.getByLabel('Search all your notes')
  await expect(box).toBeFocused()
  await page.keyboard.type('table hash')
  await expect(page.getByRole('status').filter({ hasText: 'results' })).toHaveText('4 results')
  await expect(page.locator('.search h2')).toHaveText(['CS 240', 'MATH 135'])
  await expect(page.locator('.result').first()).toContainText('Hash table: maps keys')
  await expect(page.locator('.result mark').first()).toHaveText('Hash')
  await expect(page.locator('.search')).not.toContainText('[[')

  // Results open at their place, even in another course, and lead back.
  await page.locator('.result').last().click()
  await expect(page.locator('.reading pre')).toBeInViewport()
  await expect(page.getByRole('heading', { name: 'Logic' })).toBeVisible()
  await page.getByRole('button', { name: 'Back to search' }).click()
  await expect(box).toHaveValue('table hash')
  await expect(page.locator('.result')).toHaveCount(4)
  await page.keyboard.type('zebra') // the old search is selected, ready to be replaced
  await expect(page.getByText('Nothing in your notes has “zebra”.')).toBeVisible()

  // Choosing a course leaves the search.
  await page.getByRole('button', { name: 'CS 240' }).click()
  await expect(note).toBeVisible()
  expect(errors).toEqual([])
})

test('explore the map', async ({ page, notesDir }) => {
  const errors = errorsOf(page)
  const file = join(notesDir, 'CS 240', 'Notes.md')
  await mkdir(join(notesDir, 'CS 240'))
  await writeFile(file, [
    '# Lecture 1: Hashing', 'Hash table :: maps keys with a [[hash function]]', 'Chaining :: one list per slot of a hash table', 'B-tree :: wide tree', '',
    ...Array(60).fill('filler'), '', '# Lecture 2: Trees', 'Heap :: tree with the best on top', '! A heap can be stored like a [[hash table]], in an array', ''].join('\n'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Map', exact: true }).click()
  const details = page.locator('.details')
  const nodes = () => page.evaluate(() => {
    const cy = (document.querySelector('.canvas > [role=img]') as unknown as { _cyreg?: { cy: any } })?._cyreg?.cy
    return cy ? Object.fromEntries(cy.nodes().map((n: any) => [n.id(), n.renderedPosition()])) as Record<string, { x: number; y: number }> : {}
  })
  await expect.poll(async () => Object.keys(await nodes()).sort()).toEqual(['chaining', 'hash function', 'hash table', 'heap'])
  await expect(page.locator('.alone')).toContainText('B-tree')

  // Click a concept on the drawing.
  const at = (await nodes())['heap']!
  await page.locator('.canvas > [role=img]').click({ position: at })
  await expect(details.getByRole('heading', { name: 'Heap' })).toBeVisible()
  await expect(details).toContainText('A heap can be stored like a hash table')
  await details.getByRole('button', { name: /^A heap can be stored/ }).click()
  await expect(page.locator('.reading').getByText('A heap can be stored')).toBeInViewport()
  await expect(page.locator('.sidebar [aria-current="true"]')).toContainText('Trees')
  await page.getByRole('button', { name: 'Back to map' }).click()
  await expect(details.getByRole('heading', { name: 'Heap' })).toBeVisible()

  // Define a concept that was only linked.
  await details.getByRole('button', { name: 'Hash table', exact: true }).click()
  await details.getByRole('button', { name: 'hash function', exact: true }).first().click()
  await details.getByLabel('What does “hash function” mean?').fill('key to index')
  await details.getByRole('button', { name: 'Save definition' }).click()
  await expect(details.locator('.meaning')).toContainText('key to index')
  await expect.poll(() => readFile(file, 'utf8')).toContain('hash function :: key to index')
  await page.keyboard.press('Escape')
  await expect(details).toHaveCount(0)

  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/map.png` })

  // Leave out what was only named together.
  await page.getByLabel('Named together').uncheck()
  await expect(page.locator('.alone')).toContainText('Chaining')
  await page.getByLabel('Named together').check()

  // The outline has the same concepts, and works from the keyboard.
  await page.getByRole('button', { name: 'By lecture' }).click()
  await expect(page.locator('.tree .concept')).toHaveCount(5)
  await page.getByLabel('Find a concept').fill('hash')
  await expect(page.locator('.tree .concept')).toHaveText(['Hash table', 'hash function'])
  await page.keyboard.press('Enter')
  await expect(details.getByRole('heading', { name: 'Hash table' })).toBeVisible()
  await page.getByLabel('Lecture', { exact: true }).selectOption({ label: 'Lecture 2: Trees' })
  await expect(page.locator('.tree .concept')).toHaveText(['Heap'])
  await page.getByRole('button', { name: /^Lecture 2: Trees 1/ }).click()
  await expect(page.locator('.tree .concept')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('a mistake in the app never leaves an empty page', async ({ page }) => {
  await page.route('**/api/courses', (route) => route.fulfill({ json: [{ name: 'Broken', notes: [{ name: 'A', lectures: [], concepts: [] }, { name: 'B', concepts: [] }] }] }))
  await page.route('**/api/courses/Broken/notes/A', (route) => route.fulfill({ json: { text: '', version: '1' } }))
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Your saved notes are not affected')
  await expect(page.getByRole('button', { name: 'Reload' })).toBeVisible()
})
