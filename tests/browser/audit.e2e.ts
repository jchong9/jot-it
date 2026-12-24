import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from './fixture.ts'

const shots = process.env.SHOTS

test('ask and answer questions, and mark unfinished thoughts', async ({ page, notesDir }) => {
  const file = join(notesDir, 'CS', 'Notes.md')
  await mkdir(join(notesDir, 'CS'))
  await writeFile(file, 'intro [[heap]]\n')
  await page.goto('/')
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  const text = () => readFile(file, 'utf8')
  await note.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.getByRole('button', { name: 'Question' }).click()
  await expect(note.locator('.ghost')).toHaveText('What do you want to ask?')

  // Enter goes from the question to its answer; Enter again leaves it open.
  await page.keyboard.type('Why primes\n')
  await expect(note.locator('.ghost')).toContainText('Write the answer')
  if (shots) await page.screenshot({ path: `${shots}/answer.png` })
  await page.keyboard.type('fewer clashes\n\n? Still open\n\nafter')
  await expect.poll(text).toBe('intro [[heap]]\n? Why primes\n- fewer clashes\n? Still open\nafter')

  // Straight past the answer, without the question turning into a heading.
  await page.keyboard.type('\n? Skipped\n')
  await expect(note.locator('.md-h2')).toHaveCount(0)
  await page.keyboard.type('\nlast')
  await expect.poll(text).toMatch(/after\n\? Skipped\nlast$/)
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('intro [[heap]]\n? Why primes\n')
  await page.keyboard.type('fewer clashes\n\n? Still open\n\nafter')

  // An open question offers to be answered.
  const add = note.getByRole('button', { name: 'Add answer' })
  await expect(add).toHaveCount(1)
  await add.click()
  await page.keyboard.type('now answered')
  await expect(add).toHaveCount(0)
  await expect.poll(text).toContain('? Still open\n- now answered\nafter')

  // Unfinished can be put on and taken off.
  await note.getByText('after').click()
  await page.keyboard.press('End')
  const unfinished = page.getByRole('button', { name: 'Unfinished' })
  await unfinished.click()
  await page.keyboard.type('ask prof')
  await expect.poll(text).toMatch(/after \?\?\? ask prof$/)
  await unfinished.click()
  await expect.poll(text).toMatch(/after ask prof$/)

  // Define a concept from its link.
  await note.getByText('[[heap]]').hover()
  await page.getByRole('button', { name: 'Define it' }).click()
  await page.keyboard.type('a tree')
  await expect.poll(text).toContain('intro [[heap]]\n\nheap :: a tree\n\n? Why primes')
})

test('keep your place between screens', async ({ page, notesDir }) => {
  for (const course of ['A', 'B']) await mkdir(join(notesDir, course))
  const lines = Array.from({ length: 150 }, (_, i) => `thought ${i + 1} end`)
  await writeFile(join(notesDir, 'A', 'Notes.md'), `# Lecture 1: One (2026-12-01)\n${lines.join('\n')}`)
  await writeFile(join(notesDir, 'B', 'Notes.md'), '? open question')
  await page.goto('/')
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  const write = page.getByRole('button', { name: 'Write', exact: true })
  const read = page.getByRole('button', { name: 'Read', exact: true })
  await expect(write).toHaveAttribute('aria-pressed', 'true')
  await note.click()
  await page.keyboard.press('ControlOrMeta+End')
  await expect(note.getByText('thought 150 end')).toBeInViewport()

  // A peek at Read shows the same part, and comes back to the cursor.
  await read.click()
  await expect(page.locator('.reading').getByText('thought 145 end')).toBeInViewport()
  await write.click()
  await page.keyboard.type('!')
  await expect(note.getByText('thought 150 end!')).toBeInViewport()

  // After scrolling in Read, Write opens there instead.
  await read.click()
  await page.locator('.reading').getByText('thought 60 end').evaluate((e) => e.scrollIntoView({ block: 'start' }))
  await write.click()
  await expect(note.getByText('thought 62 end')).toBeInViewport()

  // Changing course keeps the screen, and the menu closes by itself.
  await page.getByRole('button', { name: /^Gaps/ }).click()
  await page.getByRole('button', { name: 'B', exact: true }).click()
  await expect(page.locator('.gaps section li')).toContainText('open question')
  await page.getByLabel('Manage').click()
  await expect(page.getByRole('button', { name: 'Delete course' })).toBeVisible()
  await page.locator('.gaps').click({ position: { x: 300, y: 400 } })
  await expect(page.getByRole('button', { name: 'Delete course' })).toBeHidden()
})
