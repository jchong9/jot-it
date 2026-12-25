import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixture.ts'

const editor = (page: Page) => page.getByRole('textbox', { name: 'Note', exact: true })
const status = (page: Page, text: RegExp) => page.locator('header').getByRole('status').filter({ hasText: text })
/** What the browser says when you come back to the window. */
const comeBack = (page: Page) => page.evaluate(() => { window.dispatchEvent(new Event('focus')) })

async function start(page: Page, notesDir: string, notes: Record<string, string>) {
  await mkdir(join(notesDir, 'CS'))
  for (const [name, text] of Object.entries(notes)) await writeFile(join(notesDir, 'CS', `${name}.md`), text)
  await page.goto('/')
  await expect(status(page, /^Saved$/)).toBeVisible()
  return (name: string) => readFile(join(notesDir, 'CS', `${name}.md`), 'utf8')
}

test('changes made elsewhere are combined with what you are typing', async ({ page, notesDir }) => {
  const read = await start(page, notesDir, { Notes: 'first\n\nmiddle\n\nlast\n' })
  await writeFile(join(notesDir, 'CS', 'Notes.md'), 'first, from my phone\n\nmiddle\n\nlast\n')
  await editor(page).getByText('last').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' typed here')
  await expect.poll(() => read('Notes')).toBe('first, from my phone\n\nmiddle\n\nlast typed here\n')
  await expect(editor(page)).toContainText('first, from my phone')
  await expect(status(page, /^Saved$/)).toBeVisible()

  // The cursor stayed put, and a second round starts from the combined text.
  await page.keyboard.type(' and on')
  await expect.poll(() => read('Notes')).toBe('first, from my phone\n\nmiddle\n\nlast typed here and on\n')
  await writeFile(join(notesDir, 'CS', 'Notes.md'), 'first\n\nmiddle\n\nlast typed here and on\n')
  await page.keyboard.type('!')
  await expect.poll(() => read('Notes')).toBe('first\n\nmiddle\n\nlast typed here and on!\n')
})

test('coming back shows what changed while you were away', async ({ page, notesDir }) => {
  const read = await start(page, notesDir, { Notes: 'old\n', Other: 'the other note\n' })
  await writeFile(join(notesDir, 'CS', 'Notes.md'), 'new\n')
  await comeBack(page)
  await expect(editor(page)).toContainText('new')

  // And typing goes on from there, without a conflict.
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('more')
  await expect.poll(() => read('Notes')).toBe('new\nmore')

  await rm(join(notesDir, 'CS', 'Notes.md'))
  await comeBack(page)
  await expect(editor(page)).toContainText('the other note')
})

test('a note that cannot be saved stays open, and is saved once it can be', async ({ page, notesDir }) => {
  const read = await start(page, notesDir, { Notes: 'mine\n', Other: 'the other note\n' })
  let down = true
  await page.route('**/api/**', (route) => (down && route.request().method() === 'PUT' ? route.abort() : route.continue()))
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('precious')
  await page.getByRole('button', { name: 'Other', exact: true }).click()
  await expect(page.getByText('This note has unsaved changes')).toBeVisible()
  await expect(editor(page)).toContainText('precious')
  expect(await read('Notes')).toBe('mine\n')

  down = false
  await expect(status(page, /^Saved$/)).toBeVisible({ timeout: 8000 })
  expect(await read('Notes')).toBe('mine\nprecious')
  await page.getByRole('button', { name: 'Other', exact: true }).click()
  await expect(editor(page)).toContainText('the other note')
  await expect(page.getByText('This note has unsaved changes')).toHaveCount(0)
})

test('opening several notes quickly ends on the last one', async ({ page, notesDir }) => {
  const read = await start(page, notesDir, { A: 'text of a\n', B: 'text of b\n', C: 'text of c\n' })
  // The first asked for is the last to arrive.
  await page.route(/B/, async (route) => { await new Promise((r) => setTimeout(r, 500)); await route.continue() })
  await page.getByRole('button', { name: 'B', exact: true }).click()
  await page.getByRole('button', { name: 'C', exact: true }).click()
  await expect(editor(page)).toContainText('text of c')
  await page.waitForTimeout(700)
  await expect(editor(page)).toContainText('text of c')
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('typed')
  await expect.poll(() => read('C')).toBe('text of c\ntyped')
  expect(await read('B')).toBe('text of b\n')
})
