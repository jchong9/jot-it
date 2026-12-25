import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from './fixture.ts'

const shots = process.env.SHOTS

test('add headings and rearrange notes', async ({ page, notesDir }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const file = join(notesDir, 'CS 240', 'Notes.md')
  await mkdir(join(notesDir, 'CS 240'))
  await writeFile(file, '# Lecture 1: Hashing\nHash table :: maps keys\n- fast\n\n- Collisions\n! Chaining uses lists\n\n## Resizing\nDouble the size\n\n# Lecture 2: Trees\nBalanced ???\n')
  await page.goto('/')
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  const text = () => readFile(file, 'utf8')
  const items = page.locator('.arrange-list li[data-unit]')

  // The Heading button turns a bullet into a heading and back.
  await note.getByText('Collisions').click()
  const heading = page.getByRole('button', { name: 'Heading', exact: true })
  await heading.click()
  await expect(note.locator('.cm-line').nth(4)).toHaveText('## Collisions')
  await heading.click()
  await expect(note.locator('.cm-line').nth(4)).toHaveText('Collisions')
  await heading.click()
  await note.getByText('Lecture 2').click()
  await heading.click() // lectures stay lectures
  await expect(note).toContainText('# Lecture 2: Trees')

  await page.getByLabel('Manage').click()
  await page.getByRole('button', { name: 'Arrange' }).click()
  await expect(items).toHaveCount(8)
  if (shots) await page.screenshot({ path: `${shots}/arrange.png` })
  // A whole section moves, and focus follows so it can be pressed again.
  const down = page.getByRole('button', { name: 'Move “Collisions” down' })
  await down.click()
  await expect(items.nth(4)).toContainText('Collisions')
  await expect(items.nth(5)).toContainText('Chaining uses lists')
  await expect(down).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(items.nth(6)).toContainText('Collisions') // now the end of lecture 2
  await expect(page.getByRole('button', { name: 'Move “Collisions” up' })).toBeFocused()
  await expect.poll(text).toBe('# Lecture 1: Hashing\nHash table :: maps keys\n- fast\n\n## Resizing\nDouble the size\n\n# Lecture 2: Trees\nBalanced ???\n\n## Collisions\n! Chaining uses lists\n')

  const undo = page.getByRole('button', { name: 'Undo move' })
  await undo.click()
  await undo.click()
  await expect(undo).toBeDisabled()
  await expect(items.nth(2)).toContainText('Collisions')

  // Drag lecture 2 above lecture 1, seeing only the headings.
  await page.getByLabel('Headings only').check()
  await expect(items).toHaveCount(4)
  const box = async (n: number) => (await items.nth(n).locator('.grip').boundingBox())!
  const [last, first] = [await box(3), await box(0)]
  await page.mouse.move(last.x + 10, last.y + 10)
  await page.mouse.down()
  await page.mouse.move(first.x + 10, first.y + 4, { steps: 4 })
  await expect(page.locator('.drop')).toBeVisible()
  await page.mouse.up()
  await expect(items.first()).toContainText('Lecture 2: Trees')
  // Dropping something where it started changes nothing.
  const same = await box(1)
  await page.mouse.move(same.x + 10, same.y + 10)
  await page.mouse.down()
  await page.mouse.move(same.x + 12, same.y + 12)
  await page.mouse.up()
  await expect.poll(text).toMatch(/^# Lecture 2: Trees\nBalanced \?\?\?\n\n# Lecture 1: Hashing\nHash table :: maps keys\n- fast\n\n## Collisions/)
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(note).toBeVisible()
  await page.getByRole('button', { name: '1 Hashing' }).click()
  await page.keyboard.type('!')
  await expect.poll(text).toContain('# Lecture 1: Hashing!')
  expect(errors).toEqual([])
})
