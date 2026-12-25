import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixture.ts'

/** Notes what the open dialog looks like in every frame drawn while `act` runs. */
async function framesOf(page: Page, act: () => Promise<void>) {
  await page.evaluate(() => {
    const seen: { rows: number; top: number; open: number }[] = []
    Object.assign(window, { seen, watching: true })
    const look = () => {
      const open = document.querySelectorAll('dialog[open]')
      const last = open[open.length - 1]
      seen.push({ open: open.length, rows: last?.querySelectorAll('li').length ?? 0, top: last?.getBoundingClientRect().top ?? 0 })
      if ((window as unknown as { watching: boolean }).watching) requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  await act()
  return page.evaluate(() => {
    const w = window as unknown as { watching: boolean; seen: { rows: number; top: number; open: number }[] }
    w.watching = false
    return w.seen
  })
}

test('restore deleted notes, or delete them permanently', async ({ page, notesDir }) => {
  await mkdir(join(notesDir, 'CS'))
  await writeFile(join(notesDir, 'CS', 'Ideas.md'), 'a thought about heaps\n')
  await writeFile(join(notesDir, 'CS', 'Notes.md'), '# Lecture 1: Trees\n')
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const trash = page.getByRole('dialog', { name: 'Deleted notes' })
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  const remove = async (what: 'note' | 'course') => {
    await page.getByLabel('Manage').click()
    await button(`Delete ${what}`).click()
    await page.getByRole('dialog').getByRole('button', { name: `Delete ${what}` }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }

  await button('Ideas').click()
  await remove('note')
  await expect(note).toContainText('Trees')
  await button('Settings').click()
  await button('View deleted').click()
  await expect(trash.getByRole('listitem')).toHaveCount(1)
  await expect(trash).toContainText('a thought about heaps')

  // Restoring leaves the open note alone, and there is nothing left to undo.
  await trash.getByRole('button', { name: 'Restore Ideas' }).click()
  await expect(trash.getByRole('status')).toHaveText('Restored “Ideas” to CS.')
  await expect(trash.getByRole('listitem')).toHaveCount(0)
  await trash.getByRole('button', { name: 'Done' }).click()
  await expect(button('Undo')).toHaveCount(0)
  await expect(note).toContainText('Trees')
  await button('Ideas').click()
  await expect(note).toContainText('a thought about heaps')

  // From the start screen, where there are no settings.
  await remove('note')
  await remove('course')
  await page.reload()
  await button('View deleted notes').click()
  await expect(trash.getByRole('listitem')).toHaveCount(2)
  await trash.getByRole('button', { name: 'Delete Ideas permanently' }).click()
  await expect(trash.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await trash.getByRole('button', { name: 'Cancel' }).click()
  await expect(trash.getByRole('listitem')).toHaveCount(2)
  await trash.getByRole('button', { name: 'Delete Ideas permanently' }).click()
  const sure = trash.getByRole('button', { name: 'Delete permanently', exact: true })
  await page.setViewportSize({ width: 320, height: 568 })
  await trash.getByRole('button', { name: 'Cancel' }).click()
  await trash.getByRole('button', { name: 'Delete Ideas permanently' }).click()
  await expect(sure).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 1280, height: 720 })
  await sure.click()
  await expect(trash.getByRole('listitem')).toHaveCount(1)
  expect(await readdir(join(notesDir, '.trash'))).toHaveLength(1)

  await trash.getByRole('button', { name: 'Restore CS' }).click()
  await expect(note).toContainText('Trees')
  await expect(trash.getByRole('listitem')).toHaveCount(0)
  await trash.getByRole('button', { name: 'Done' }).click()

  await remove('course')
  await page.reload()
  await button('View deleted notes').click()
  await trash.getByRole('button', { name: 'Delete all' }).click()
  await trash.getByRole('button', { name: 'Delete all permanently' }).click()
  await expect(trash.getByRole('listitem')).toHaveCount(0)
  expect(await readdir(join(notesDir, '.trash'))).toEqual([])
})

test('deleted notes open, and are restored, without a flicker', async ({ page, notesDir }) => {
  await mkdir(join(notesDir, 'CS'))
  await writeFile(join(notesDir, 'CS', 'Notes.md'), 'x')
  await mkdir(join(notesDir, '.trash'))
  for (const n of [1, 2, 3]) await writeFile(join(notesDir, '.trash', `2026-12-2${n}T10-00-00.000Z aaa${n} CS › Old ${n}.md`), 'text')
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const rows = page.getByRole('dialog', { name: 'Deleted notes' }).getByRole('listitem')
  await page.route('**/api/trash', async (route) => { await new Promise((done) => setTimeout(done, 150)); await route.continue() })

  await button('Settings').click()
  const opening = await framesOf(page, async () => { await button('View deleted').click(); await expect(rows).toHaveCount(3) })
  expect(opening.every((f) => f.open === 1 && f.rows > 0)).toBe(true) // Settings, until the list is ready
  const restoring = await framesOf(page, async () => { await button('Restore Old 2').click(); await expect(rows).toHaveCount(2) })
  expect(new Set(restoring.map((f) => f.top)).size).toBe(1)
  expect(restoring.every((f) => f.rows >= 2)).toBe(true)
  await button('Done').click()
  await expect(button('Settings')).toBeFocused()
})
