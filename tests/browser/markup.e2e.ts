import { expect, test } from './fixture.ts'

const shots = process.env.SHOTS

test('customize the markup', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Course name').fill('CHEM 110')
  await page.getByRole('button', { name: 'Create course' }).click()
  await expect(page.getByRole('button', { name: 'CHEM 110' })).toHaveAttribute('aria-expanded', 'true')

  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  const gaps = note.locator('.hl-gap')
  await note.click()
  await page.keyboard.type('Non-competitive: ??? check the slides\ntodo ask about Vmax')
  await expect(gaps).toHaveText(['??? check the slides'])

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Customize markup' }).click()
  const dialog = page.getByRole('dialog')
  if (shots) await page.screenshot({ path: `${shots}/markup.png` })
  await dialog.getByLabel('Ignore capitals').check()
  await dialog.getByLabel('Key point marker').fill('?')
  // Both sides of a clash are named while typing, and every example stays.
  await expect(dialog.getByText('Also used for questions')).toBeVisible()
  await expect(dialog.getByText('Also used for key points')).toBeVisible()
  await expect(dialog.locator('.example')).toHaveCount(5)
  await expect(dialog.locator('.example .hl-key')).toHaveText('Enzymes are reusable')
  await expect(dialog.locator('.example .hl-question')).toHaveText('Why does heat matter')
  if (shots) await page.screenshot({ path: `${shots}/markup-clash.png` })
  await dialog.getByLabel('Link end').fill('')
  await expect(dialog.getByText('Enter a marker')).toBeVisible()
  await expect(dialog.locator('.example')).toHaveCount(4)
  await dialog.getByLabel('Link end').fill(']]')
  await dialog.getByRole('button', { name: 'Save markup' }).click()
  await expect(dialog.getByLabel('Key point marker')).toBeFocused() // not saved
  await dialog.getByLabel('Key point marker').fill('KEY')
  await dialog.getByLabel('Definition marker').fill('=')
  await dialog.getByRole('button', { name: 'Save markup' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(gaps).toHaveText(['??? check the slides', 'todo ask about Vmax']) // updates the open note at once

  await page.keyboard.type('\nMoles')
  await page.getByRole('button', { name: 'Definition', exact: true }).click()
  await page.keyboard.type('an amount\nBalance first')
  await page.getByRole('button', { name: 'Key point' }).click()
  await expect(note).toContainText('Moles = an amount')
  await expect(note.locator('.hl-key')).toHaveText('Balance first')
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()

  await page.reload()
  await expect(gaps).toHaveCount(2)
  await page.setViewportSize({ width: 390, height: 800 })
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Customize markup' }).click()
  if (shots) await page.screenshot({ path: `${shots}/markup-phone.png` })
  await dialog.getByRole('button', { name: 'Use standard markup' }).click()
  await dialog.getByRole('button', { name: 'Save markup' }).click()
  await expect(gaps).toHaveCount(1)
})
