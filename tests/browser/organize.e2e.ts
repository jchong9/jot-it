import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixture.ts'

const shots = process.env.SHOTS

/** Checks the current screen at phone width. */
async function narrow(page: Page, name: string) {
  const size = page.viewportSize()!
  await page.setViewportSize({ width: 390, height: 760 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  if (shots) await page.screenshot({ path: `${shots}/${name}-narrow.png` })
  await page.setViewportSize(size)
}

test('work through gaps and read the overview', async ({ page, notesDir }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const folder = join(notesDir, 'CS 240')
  await mkdir(folder)
  await writeFile(join(folder, 'Notes.md'), [
    '# Lecture 1: Hashing (2026-12-01)', 'Hash table :: maps keys to [[bucket]]s', '- average lookup is $O(1)$', '', '## Collisions',
    '! Chaining keeps a list per bucket', '- simple', '? Why prime sizes', '', '! Compare the two:', '', '| | Chaining |', '| --- | --- |', '| Memory | ??? |', '',
    '# Lecture 3: Trees (2026-12-08)', 'Rotations are used because', '', ...Array(60).fill('filler thought here')].join('\n'))
  await writeFile(join(folder, 'Week 4.md'), '# Lecture 4: Heaps\n! A **heap** is a complete tree\nHash tables :: arrays plus a hash function\n')
  await page.goto('/')
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  const gapsButton = page.getByRole('button', { name: /^Gaps/ })
  const item = (text: string) => page.locator('.gaps section li').filter({ hasText: text })
  await expect(gapsButton).toHaveText('Gaps 4')

  await gapsButton.click()
  await expect(page.locator('.gaps section li')).toHaveCount(4)
  await expect(item('Why prime sizes')).toContainText('Question without an answer')
  if (shots) await page.screenshot({ path: `${shots}/gaps.png` })
  await narrow(page, 'gaps')

  // Answer and define without leaving the list.
  await page.getByRole('button', { name: 'Answer: Why prime sizes' }).click()
  await page.getByLabel('Answer to “Why prime sizes”').fill('fewer clashes')
  if (shots) await page.screenshot({ path: `${shots}/gaps-answer.png` })
  await page.getByRole('button', { name: 'Save answer' }).click()
  await expect(item('Why prime sizes')).toHaveCount(0)
  await page.getByRole('button', { name: 'Define: bucket' }).click()
  await page.getByLabel('What does “bucket” mean?').fill('one slot of the array')
  await page.getByRole('button', { name: 'Save definition' }).click()

  // Others open in the note, with a way back.
  await page.getByRole('button', { name: 'Fix: Rotations' }).click()
  await expect(note).toBeFocused()
  await expect(note.getByText('Rotations are used because')).toBeInViewport()
  await page.getByRole('button', { name: 'Back to gaps' }).click()
  await expect(gapsButton).toHaveText('Gaps 2')
  await expect.poll(() => readFile(join(folder, 'Notes.md'), 'utf8')).toContain('- average lookup is $O(1)$\n\nbucket :: one slot of the array\n\n## Collisions')
  expect(await readFile(join(folder, 'Notes.md'), 'utf8')).toContain('? Why prime sizes\n- fewer clashes\n')

  // Dismissing lasts, and can be reversed.
  await page.getByRole('button', { name: 'Dismiss: Rotations' }).click()
  await expect(gapsButton).toHaveText('Gaps 1')
  await page.reload()
  await expect(gapsButton).toHaveText('Gaps 1')
  await gapsButton.click()
  await page.getByText('1 dismissed').click()
  await page.getByRole('button', { name: 'Restore: Rotations' }).click()
  await expect(gapsButton).toHaveText('Gaps 2')
  await page.getByLabel(/Also show possible gaps/).check()
  await expect(item('Lecture 2')).toContainText('No notes for this lecture')
  await page.getByLabel(/Also show possible gaps/).uncheck()

  // The overview gathers both notes.
  await page.getByRole('button', { name: 'Overview' }).click()
  const overview = page.locator('.overview')
  await expect(overview.locator('h2')).toHaveText(['Lecture 1: Hashing', 'Lecture 3: Trees', 'Lecture 4: Heaps', 'Glossary', 'Still unfinished'])
  await expect(overview.locator('h3')).toHaveText(['Collisions'])
  await expect(overview.locator('.is-key')).toHaveCount(3)
  await expect(overview.locator('.is-question')).toContainText('fewer clashes')
  await expect(overview.locator('.points table')).toContainText('Memory')
  await expect(overview.locator('.points strong')).toHaveText('heap')
  await expect(overview.locator('dt')).toHaveText(['bucket', 'Hash table'])
  await expect(overview.locator('dd')).toHaveCount(3) // both definitions of a hash table
  await expect(overview.locator('dd .katex')).toHaveCount(1)
  if (shots) await page.screenshot({ path: `${shots}/overview.png` })
  await narrow(page, 'overview')

  // Unmarked notes are a click away, and can be made key points there, in any note.
  const trees = overview.locator('section').filter({ hasText: 'Lecture 3: Trees' })
  await trees.getByRole('button', { name: /^Show its other 61 notes/ }).click()
  await expect(trees.locator('.is-other')).toHaveCount(61)
  await trees.getByRole('button', { name: 'Show less' }).click()
  await overview.getByRole('button', { name: /^Other notes/ }).click()
  if (shots) await page.screenshot({ path: `${shots}/overview-all.png` })
  await narrow(page, 'overview-all')
  await trees.locator('.is-other').nth(1).getByRole('button', { name: 'Make key point' }).click()
  await expect(trees.locator('.is-key')).toHaveText(/filler thought here/)
  await expect.poll(() => readFile(join(folder, 'Notes.md'), 'utf8')).toContain('because\n\n! filler thought here\nfiller')
  await overview.getByRole('button', { name: /^Other notes/ }).click()

  // Print shows only the overview, in full.
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.sidebar')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeHidden()
  if (shots) await page.pdf({ path: `${shots}/overview.pdf`, format: 'Letter', margin: { top: '1.5cm', bottom: '1.5cm', left: '1.5cm', right: '1.5cm' } })
  await page.emulateMedia({ media: 'screen' })

  // Every item leads back to its place, even in another note.
  await overview.locator('.points > li').last().hover()
  await overview.locator('.points > li').last().getByRole('button', { name: 'In notes' }).click()
  await expect(page.getByRole('heading', { name: 'Week 4' })).toBeVisible()
  await expect(page.locator('.reading .hl-key')).toContainText('complete tree')
  await page.getByRole('button', { name: 'Back to overview' }).click()
  await expect(overview.locator('.points > li').last()).toBeInViewport() // where you left it
  await overview.getByRole('button', { name: 'Lecture 3: Trees' }).click()
  await expect(page.locator('.reading h1').filter({ hasText: 'Trees' })).toBeInViewport()

  // The line being typed isn't counted until it is left.
  await page.getByRole('button', { name: 'Write', exact: true }).click()
  await note.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('\n? Half a question')
  await page.waitForTimeout(200)
  await expect(gapsButton).toHaveText('Gaps 2')
  await page.keyboard.type('\n')
  await expect(gapsButton).toHaveText('Gaps 2') // its answer is being started
  await page.keyboard.type('\n')
  await expect(gapsButton).toHaveText('Gaps 3')
  expect(errors).toEqual([])
})
