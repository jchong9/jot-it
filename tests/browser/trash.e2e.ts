import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from './fixture.ts'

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
