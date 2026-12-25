import { expect, test } from './fixture.ts'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const shots = process.env.SHOTS

test('write notes, reload, and handle outside changes', async ({ page, notesDir }) => {
  const file = (...parts: string[]) => join(notesDir, ...parts)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  const saved = page.getByRole('status').filter({ hasText: /^Saved$/ })

  await page.goto('/')
  if (shots) await page.screenshot({ path: `${shots}/first.png` })
  await page.getByLabel('Course name').fill('BIO 201')
  await page.getByRole('button', { name: 'Create course' }).click()

  await page.getByRole('button', { name: 'New lecture' }).click()
  await page.keyboard.type('Cells')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Cell :: the smallest living unit\n! All life is made of cells\nPlain thought')
  await page.getByRole('button', { name: 'New lecture' }).click()
  await page.keyboard.type('Enzymes')
  await page.keyboard.press('Enter')
  await page.keyboard.type('## Inhibition\nCompetitive inhibitor')
  await page.getByRole('button', { name: 'Definition', exact: true }).click()
  await page.keyboard.type('binds the [[active site]]\nMore substrate overcomes it')
  await page.getByRole('button', { name: 'Key point' }).click()
  await page.keyboard.type('\nWhy does Vmax stay the same')
  await page.getByRole('button', { name: 'Question' }).click()
  await page.keyboard.type('\n\nNon-competitive: ???')
  await expect(page.getByRole('button', { name: '2 Enzymes' })).toHaveAttribute('aria-current', 'true')
  await expect(saved).toBeVisible()
  if (shots) await page.screenshot({ path: `${shots}/writing.png` })

  const text = await readFile(file('BIO 201', 'Notes.md'), 'utf8')
  expect(text).toMatch(/^# Lecture 1: Cells \(\d{4}-\d\d-\d\d\)\nCell :: the smallest living unit\n! All life/)
  expect(text).toContain('Competitive inhibitor :: binds the [[active site]]\n! More substrate overcomes it\n? Why does Vmax stay the same\nNon-competitive: ???')

  await page.reload()
  await expect(note).toContainText('the smallest living unit')

  // A second note continues the course's lecture numbers.
  await page.getByRole('button', { name: 'Add a note' }).click()
  await page.getByLabel('Note name').fill('Week 3')
  await page.getByRole('button', { name: 'Create note' }).click()
  await expect(page.getByRole('heading', { name: 'Week 3' })).toBeVisible()
  await page.getByRole('button', { name: 'New lecture' }).click()
  await expect(note).toContainText('Lecture 3: Untitled')

  // Switching straight after typing must not lose text or mix up notes.
  await page.keyboard.type('Transport')
  await page.getByRole('button', { name: '1 Cells' }).click()
  await expect(note).toContainText('the smallest living unit')
  expect(await readFile(file('BIO 201', 'Week 3.md'), 'utf8')).toContain('Lecture 3: Transport')

  // An outside change is never overwritten silently.
  await writeFile(file('BIO 201', 'Notes.md'), '# Lecture 1: Outside\n')
  await note.click()
  await page.keyboard.type('MINE ')
  await expect(page.getByText('changed outside this window')).toBeVisible()
  expect(await readFile(file('BIO 201', 'Notes.md'), 'utf8')).toBe('# Lecture 1: Outside\n')
  await page.getByRole('button', { name: 'Keep what’s here' }).click()
  await expect(saved).toBeVisible()
  expect(await readFile(file('BIO 201', 'Notes.md'), 'utf8')).toContain('MINE ')

  await page.getByLabel('Manage').click()
  await page.getByRole('button', { name: 'Rename course' }).click()
  await page.getByLabel('Course name').fill('a/b')
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('can’t') // before saving
  await page.getByLabel('Course name').fill('Biology')
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Biology' })).toBeVisible()
  await note.click()
  await page.keyboard.type('after rename ')
  await expect(saved).toBeVisible()
  expect(await readFile(file('Biology', 'Notes.md'), 'utf8')).toContain('after rename')

  // Choosing the other version still keeps mine among the earlier versions.
  await writeFile(file('Biology', 'Notes.md'), '# Lecture 1: Outside again\n')
  await page.keyboard.type('KEEP ME')
  await page.getByRole('button', { name: 'Use the other version' }).click()
  await expect(note).toContainText('Outside again')
  const versions = await readdir(file('Biology', '.history', 'Notes'))
  const texts = await Promise.all(versions.map((v) => readFile(file('Biology', '.history', 'Notes', v), 'utf8')))
  expect(texts.some((t) => t.includes('KEEP ME'))).toBe(true)

  await page.getByRole('button', { name: 'Week 3' }).click()
  await expect(page.getByRole('heading', { name: 'Week 3' })).toBeVisible()
  await page.getByLabel('Manage').click()
  await page.getByRole('button', { name: 'Delete note' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete note' }).click()
  await expect(page.getByRole('button', { name: 'Week 3' })).toHaveCount(0)
  expect(await readdir(file('.trash'))).toHaveLength(1)

  await page.setViewportSize({ width: 390, height: 800 })
  if (shots) await page.screenshot({ path: `${shots}/phone.png` })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  expect(errors).toEqual([])
})

test('the tools show what is already applied, and take it off again', async ({ page, notesDir }) => {
  const file = join(notesDir, 'CS', 'Notes.md')
  await mkdir(join(notesDir, 'CS'))
  await writeFile(file, '# Lecture 1: Trees\nHeap :: a [[tree]] kept in order\nplain\n```\n! code\n```\n')
  await page.goto('/')
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  const tools = page.getByRole('toolbar')
  const tool = (name: string) => tools.getByRole('button', { name, exact: true })
  const applied = tools.locator('[aria-pressed="true"]')
  const text = () => readFile(file, 'utf8')

  await note.getByText('Lecture 1').click()
  await expect(applied).toHaveText(['Heading'])
  await note.getByText('kept in order').click()
  await page.keyboard.press('End')
  await expect(applied).toHaveText([/Definition/])

  // Pressing it again undoes it, and once more puts it back.
  await tool('Definition').click()
  await expect(applied).toHaveCount(0)
  await expect.poll(text).toContain('\nHeap a [[tree]] kept in order\n')
  await tool('Definition').click()
  await expect.poll(text).toContain('\nHeap :: a [[tree]] kept in order\n')

  await note.locator('.hl-link').click()
  await expect(applied).toHaveText([/Definition/, 'Link concept'])
  await tool('Link concept').click()
  await expect(applied).toHaveText([/Definition/])
  await expect.poll(text).toContain('Heap :: a tree kept in order')

  await note.getByText('plain').click()
  await expect(applied).toHaveCount(0)
  await page.keyboard.press('End')
  for (const name of ['Heading', 'Key point', 'Question', 'Unfinished']) {
    await tool(name).click()
    await expect(tool(name)).toHaveAttribute('aria-pressed', 'true')
    await tool(name).click()
    await expect(applied).toHaveCount(0)
  }
  await expect.poll(text).toContain('\nplain\n')
  await note.getByText('! code').click()
  await expect(applied).toHaveCount(0)
})
