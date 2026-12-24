import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from './fixture.ts'

test('light and dark follow the device until you choose, and paper is always white', async ({ page, notesDir }) => {
  await mkdir(join(notesDir, 'CS'))
  await writeFile(join(notesDir, 'CS', 'Notes.md'), 'Tree :: a [[graph]]\n')
  const paper = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
  const bar = page.locator('meta[name="theme-color"]')
  const [light, dark] = ['rgb(255, 255, 255)', 'rgb(20, 24, 40)']
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  expect(await paper()).toBe(dark)
  await expect(bar).toHaveAttribute('content', '#1e2540')
  await page.emulateMedia({ colorScheme: 'light' })
  expect(await paper()).toBe(light)

  const choose = async (name: string) => {
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByRole('group', { name: 'Appearance' }).getByRole('button', { name }).click()
    await page.getByRole('button', { name: 'Done' }).click()
  }
  await choose('Dark')
  expect(await paper()).toBe(dark)
  await page.reload()
  expect(await paper()).toBe(dark)
  await page.emulateMedia({ media: 'print' })
  expect(await paper()).toBe(light)

  // The drawn map is repainted too.
  await page.emulateMedia({ media: 'screen' })
  await page.getByRole('button', { name: 'Map', exact: true }).click()
  const canvas = page.locator('.canvas canvas').last()
  await expect(canvas).toBeVisible()
  await page.waitForTimeout(300)
  const before = await page.locator('.canvas').screenshot()
  await choose('Light')
  await page.waitForTimeout(300)
  expect(before.equals(await page.locator('.canvas').screenshot())).toBe(false)
  await expect(bar).toHaveAttribute('content', '#dbe4ee')
})
