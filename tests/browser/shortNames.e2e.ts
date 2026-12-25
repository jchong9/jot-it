import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from './fixture.ts'

test('one concept answers to its long and its short name', async ({ page, notesDir }) => {
  const file = join(notesDir, 'CS', 'Notes.md')
  await mkdir(join(notesDir, 'CS'))
  await writeFile(file, 'Least recently used (LRU) :: evict the oldest\nBinary search tree :: sorted\nDepth-first search :: goes deep\nDFS :: uses a stack\n\nInsert into a [[BST]]\n')
  await writeFile(join(notesDir, 'CS', 'Week 2.md'), 'Delete from a [[BST]]\n')
  await page.goto('/')
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  const button = (name: string) => page.getByRole('button', { name, exact: true })

  // Suggestions write the name you were typing.
  await note.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('Use [[lr')
  await expect(page.getByRole('listbox')).toContainText('Least recently used (LRU)')
  await page.waitForTimeout(100)
  await page.keyboard.press('Enter')
  await expect(note).toContainText('Use [[LRU]]')

  // From another note, an undefined short name can be given to its concept.
  await button('Week 2').click()
  await note.locator('.hl-link.undefined').hover()
  await button('It’s short for Binary search tree').click()
  await expect(note.locator('.hl-link.undefined')).toHaveCount(0)
  await expect(page.getByText('Not defined yet.')).toHaveCount(0)
  await expect.poll(() => readFile(file, 'utf8')).toContain('Binary search tree (BST) :: sorted')

  // The map can join two definitions of the same thing.
  await button('Map').click()
  await page.getByLabel('Find a concept').fill('dfs')
  await page.keyboard.press('Enter')
  await button('It’s short for Depth-first search').click()
  await expect(page.getByRole('complementary', { name: 'Depth-first search (DFS)' }).locator('.meaning')).toHaveCount(2)
})

test('notes open where you left them, and a deletion can be undone', async ({ page, notesDir }) => {
  await mkdir(join(notesDir, 'A'))
  await mkdir(join(notesDir, 'B'))
  const long = (name: string) => `# Lecture 1: ${name} one\n${'words\n\n'.repeat(80)}# Lecture 2: ${name} two\n${'words\n\n'.repeat(80)}`
  await writeFile(join(notesDir, 'A', 'Notes.md'), long('Alpha'))
  await writeFile(join(notesDir, 'B', 'Notes.md'), `${long('Beta')}Tree :: x\n`)
  await page.goto('/')
  const button = (name: string | RegExp) => page.getByRole('button', { name })
  const heading = (text: string) => page.locator('.cm-line', { hasText: text })
  await button(/Alpha two/).click()
  await expect(heading('Alpha two')).toBeInViewport()
  await button(/^B$/).click()
  await expect(heading('Beta one')).toBeInViewport() // not at the other note's scroll position
  await button(/^A$/).click()
  await expect(heading('Alpha two')).toBeInViewport()
  await expect(button(/Alpha two/)).toHaveAttribute('aria-current', 'true')
  await page.reload()
  await expect(heading('Alpha two')).toBeInViewport()

  await page.getByLabel('Manage').click()
  await button('Delete course').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete course' }).click()
  await expect(page.getByText('Deleted “A”.')).toBeVisible()
  await expect(button(/^A$/)).toHaveCount(0)
  await button('Undo').click()
  await expect(button(/^A$/)).toHaveAttribute('aria-expanded', 'true')
  await expect(heading('Alpha two')).toBeInViewport()
  await expect(page.getByText('Deleted “A”.')).toHaveCount(0)

  // Deleting everything leads to the start, and the message floats over it instead of pushing it down.
  for (const course of ['A', 'B']) {
    await page.getByLabel('Manage').click()
    await button('Delete course').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete course' }).click()
    await expect(page.getByText(`Deleted “${course}”.`)).toBeInViewport({ ratio: 1 })
  }
  const start = page.locator('.first')
  const place = await start.boundingBox()
  expect(place!.y).toBe(0)
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0)
  await page.setViewportSize({ width: 320, height: 568 })
  await expect(button('Dismiss')).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 1280, height: 720 })
  await button('Dismiss').click()
  await expect(page.getByText('Deleted “B”.')).toHaveCount(0)
  expect(await start.boundingBox()).toEqual(place)
})

test('a concept can have other names', async ({ page, notesDir }) => {
  const file = join(notesDir, 'CS', 'Notes.md')
  await mkdir(join(notesDir, 'CS'))
  await writeFile(file, 'Array :: slots\nHash table :: finds by key\nHash map :: in Java\n\nUse a [[dictionary]] with an array\n')
  await page.goto('/')
  const button = (name: string | RegExp) => page.getByRole('button', { name })
  const dialog = page.getByRole('dialog')

  // An undefined name goes to a concept you choose, never one chosen for you.
  await button(/^Gaps/).click()
  await button('Another name for…: dictionary').click()
  await dialog.getByRole('button', { name: 'Save name' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Choose the concept it belongs to.')
  await dialog.getByLabel('Concept').selectOption('Hash table')
  await dialog.getByRole('button', { name: 'Save name' }).click()
  await expect(page.getByText('No gaps found')).toBeVisible()
  await expect.poll(() => readFile(file, 'utf8')).toContain('Hash table (aka dictionary) :: finds by key')

  // A name with its own definition joins, and shows both meanings.
  await button(/^Map$/).click()
  await page.getByLabel('Find a concept').fill('dictionary')
  await page.keyboard.press('Enter')
  const details = page.getByRole('complementary', { name: 'Hash table' })
  await details.getByRole('button', { name: 'Add another name' }).click()
  await dialog.getByLabel('Name').fill('dictionary')
  await dialog.getByRole('button', { name: 'Add name' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Hash table already has that name.')
  await dialog.getByLabel('Name').fill('hash map')
  await dialog.getByRole('button', { name: 'Add name' }).click()
  await expect(details.locator('.meaning')).toHaveCount(2)
  await expect(details).toContainText('Also called dictionary, Hash map')
  await expect.poll(() => readFile(file, 'utf8')).toContain('Hash table (aka dictionary, hash map) :: finds by key')

  await button('Search').click()
  await page.getByLabel('Search all your notes').fill('hash map')
  await expect(page.locator('.result')).toHaveCount(3)
})
