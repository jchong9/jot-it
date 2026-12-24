import { expect, test } from './fixture.ts'

const shots = process.env.SHOTS

test('define concepts, link to them, and write multi-part notes', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Course name').fill('PHYS 1')
  await page.getByRole('button', { name: 'Create course' }).click()
  await expect(page.getByRole('button', { name: 'PHYS 1' })).toHaveAttribute('aria-expanded', 'true')

  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  const link = page.getByRole('button', { name: 'Link concept' })
  const suggestions = page.getByRole('listbox')
  await note.click()
  await link.click()
  await expect(suggestions).toContainText('No concepts yet')
  await page.keyboard.press('Escape')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Momentum :: a quantity that\n- grows with mass\nis conserved\n\nPlain sentence\n- one\ntwo\n\nCollisions conserve ')
  await expect(note.locator('.block-definition')).toHaveCount(3)

  await link.click()
  await expect(suggestions).toContainText('Momentum')
  if (shots) await page.screenshot({ path: `${shots}/suggest.png` })
  await page.keyboard.type('mom')
  await expect(suggestions.getByRole('option')).toHaveCount(2)
  await page.waitForTimeout(100) // the list ignores Enter just after it changes
  await page.keyboard.press('Enter')
  await page.keyboard.type(' but not [[energy')
  await expect(suggestions).toContainText('Not defined yet')
  await page.waitForTimeout(100)
  await page.keyboard.press('Enter')
  await expect(note).toContainText('conserve [[Momentum]] but not [[energy]]')
  await expect(note.locator('.hl-link.undefined')).toHaveText('[[energy]]')

  await note.getByText('[[Momentum]]').hover()
  const card = page.locator('.concept-card')
  await expect(card).toContainText('- is conserved')
  if (shots) await page.screenshot({ path: `${shots}/card.png` })

  // Marking a selected sentence and its bullets marks it once, as one note.
  await note.getByText('Plain sentence').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+End')
  await page.getByRole('button', { name: 'Key point' }).click()
  await expect(note.locator('.block-key')).toHaveText(['! Plain sentence', '- one', '- two'])

  // Concepts are shared across the course, and links lead back to them.
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
  await page.getByRole('button', { name: 'Add a note' }).click()
  await page.getByLabel('Note name').fill('Week 2')
  await page.getByRole('button', { name: 'Create note' }).click()
  await expect(page.getByRole('heading', { name: 'Week 2' })).toBeVisible()
  await note.click()
  await page.keyboard.type('Energy :: ability to do work\nSee [[momentums]] ')
  await expect(note.locator('.hl-link')).toHaveText('[[momentums]]')
  await expect(note.locator('.hl-link.undefined')).toHaveCount(0)
  await note.getByText('[[momentums]]').hover()
  await card.getByRole('button', { name: 'Go to definition in Notes' }).click()
  await expect(page.getByRole('heading', { name: 'Notes' })).toBeVisible()
  await expect(note.locator('.hl-link.undefined')).toHaveCount(0) // energy is defined in Week 2 now
})
