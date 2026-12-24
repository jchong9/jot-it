import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from './fixture.ts'

test('practice cards made from the notes', async ({ page, notesDir }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const folder = join(notesDir, 'CS')
  await mkdir(folder)
  await writeFile(join(folder, 'Notes.md'), [
    '# Lecture 1: Hashing', 'Hash table (aka hash map) :: finds values by key', '', '? Why prime sizes', '- fewer clashes', '',
    '! A [[hash table]] slows down when full', '! Exam on Friday', '? Still open', '', '# Lecture 2: Trees', 'Heap :: a complete tree', ''].join('\n'))
  const saved = async () => Object.values(JSON.parse(await readFile(join(folder, 'practice.json'), 'utf8').catch(() => '{"results":{}}')).results as Record<string, { got: boolean }>).map((r) => r.got)
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
  const card = page.getByRole('article')
  const answer = page.getByRole('group', { name: 'Answer' })
  await page.goto('/')
  await button('Practice').click()
  await expect(page.getByText('1 unfinished note becomes a card')).toBeVisible()
  await expect(page.getByText('1 key point isn’t a card')).toBeVisible()
  await button('Practice 4 cards').click()

  // By keyboard: Show answer is already chosen.
  await expect(card).toContainText('What does this mean?')
  await expect(card).not.toContainText('finds values')
  await expect(button('Show answer')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(answer).toBeFocused()
  await expect(answer).toContainText('finds values by key')
  await expect(answer).toContainText('Also called hash map')
  await button('Missed it').click()
  await expect.poll(saved).toEqual([false])

  // A double click shows the answer, but doesn't also mark it.
  await expect(card).toContainText('Why prime sizes')
  await button('Show answer').dblclick()
  await expect(page.getByText('Card 2 of 4')).toBeVisible()
  await expect(answer).toContainText('fewer clashes')

  // Fixing the answer in the notes keeps your place.
  await answer.getByRole('button', { name: 'In notes' }).click()
  await button('Write').click()
  await page.locator('.cm-line', { hasText: 'fewer clashes' }).click()
  await page.keyboard.press('End')
  await page.keyboard.type(' in the table')
  await button('Back to practice').click()
  await expect(answer).toContainText('fewer clashes in the table')
  await button('Got it').click()

  await expect(card.locator('.prompt')).toHaveText('A ______ slows down when full')
  await button('Show answer').click()
  await expect(answer).toContainText('A hash table slows down when full')
  await button('Got it').click()
  await button('Show answer').click()
  await button('Got it').click()
  await expect(page.getByRole('heading', { name: 'You got 3 of 4' })).toBeFocused()
  await expect(page.locator('.missed-cards li')).toHaveCount(1)

  // A wrong tap can be corrected.
  await button('Practice the one you missed').click()
  await button('Show answer').click()
  await button('Got it').click()
  await expect(page.getByRole('heading', { name: 'You got 1 of 1' })).toBeVisible()
  await button('Next round').click()
  await button('Show answer').click()
  await page.waitForTimeout(600)
  await button('Missed it').click()
  await button('Previous').click()
  await expect(button('Missed it')).toHaveAttribute('aria-pressed', 'true')
  await button('Got it').click()
  await button('End round').click()
  await expect(page.getByRole('heading', { name: 'You got 1 of 1' })).toBeVisible()
  await expect.poll(saved).toEqual([true, true, true, true])

  // Results last, and what to practice can be narrowed and turned around.
  await page.reload()
  await button('Practice').click()
  await expect(page.locator('dl')).toContainText('Got last time4')
  await page.getByLabel('What to practice').selectOption('Lecture 2: Trees')
  await button('The meaning').click()
  await button('Practice 1 card').click()
  await expect(card).toContainText('Which term is this?')
  await expect(card).toContainText('a complete tree')
  await expect(card).not.toContainText('Heap')
  await button('Show answer').click()
  await expect(answer).toContainText('Heap')

  // From the map: one concept and what it connects to.
  await button('Map').click()
  await button('By lecture').click()
  await button('Hash table').click()
  await button('Practice this and its connections').click()
  await expect(page.getByLabel('What to practice').locator('option:checked')).toHaveText('Hash table')
  await expect(button(/^Definitions 1/)).toBeVisible()
  expect(errors).toEqual([])
})

test('the map shows how practice went', async ({ page, notesDir }) => {
  const folder = join(notesDir, 'CS')
  await mkdir(folder)
  await writeFile(join(folder, 'Notes.md'), '# Lecture 1: Trees\nHeap :: a [[tree]]\nTree :: nodes and edges\nStack :: last in, first out\n')
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
  await page.goto('/')
  await button('Map').click()
  await expect(page.getByText('Concepts change color here as you practice them.')).toBeVisible()

  await button('Practice').click()
  await button('Practice 3 cards').click()
  for (const mark of ['Missed it', 'Got it']) {
    await button('Show answer').click()
    await button(mark).click()
  }
  await button('Map').click()
  await expect(page.locator('.standings button')).toHaveText(['Missed 1', 'Got 1', 'New 1'])

  await button('By lecture').click()
  const row = (name: string) => page.locator('.tree li li', { has: button(name) })
  await expect(row('Heap')).toContainText('Missed')
  await expect(row('Tree').locator('.concept')).toHaveClass(/got/)
  await button('Missed 1').click()
  await expect(page.locator('.tree .concept')).toHaveText(['Heap'])
  await button('Heap').click()
  await expect(page.locator('.details')).toContainText('1 practice card: 1 missed. Last practiced')
  await button('Missed 1').click()
  await expect(page.locator('.tree .concept')).toHaveCount(3)
})
