import { cp } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from './fixture.ts'

const shots = process.env.SHOTS

test('write on a phone', async ({ page }, info) => {
  const { width } = page.viewportSize()!
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  const tools = page.getByRole('toolbar')

  // Phone keyboards deliver Enter a moment late, so type at a human pace.
  const type = (text: string) => page.keyboard.type(text, { delay: 40 })

  await page.goto('/')
  await page.getByLabel('Course name').fill('CS 240')
  await page.getByRole('button', { name: 'Create course' }).tap()
  await tools.getByRole('button', { name: 'New lecture' }).tap()
  await type('Hashing')
  await type('\n')
  await type('Hash table')
  await tools.getByRole('button', { name: 'Define' }).tap()
  await expect(note).toBeFocused() // or the keyboard would close
  await type('maps keys to values\n- fast lookup\naverage case')
  await tools.getByRole('button', { name: 'Indent' }).tap()
  await page.keyboard.press('End')
  await type('\n')
  await type('\n')
  await type('\n')
  await type('Compare a ')
  await expect(note.locator('.block-definition').nth(2)).toHaveText(/^\s+- average case$/)

  await tools.getByRole('button', { name: 'Link' }).tap()
  await page.waitForTimeout(100) // the list ignores choices made just as it opens
  await page.getByRole('option', { name: /Hash table/ }).tap()
  await expect(note).toContainText('Compare a [[Hash table]]')
  await note.locator('.hl-link').tap()
  const card = page.locator('.concept-card')
  await expect(card).toContainText('maps keys to values')
  if (shots) await page.screenshot({ path: `${shots}/phone-${info.project.name}.png` })
  await card.getByRole('button', { name: 'Go to definition' }).tap()
  await expect(card).toHaveCount(0)

  await page.getByRole('button', { name: 'Menu', exact: true }).tap()
  if (shots) await page.screenshot({ path: `${shots}/phone-list-${info.project.name}.png` })
  await page.getByRole('button', { name: '1 Hashing' }).tap()
  await expect(page.getByRole('navigation')).toBeHidden()
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()

  // Fill in a table without typing any Markdown.
  await tools.getByRole('button', { name: 'More tools' }).tap()
  await expect(tools.getByRole('button', { name: 'Heading' })).toBeInViewport({ ratio: 1 })
  await tools.getByRole('button', { name: 'Insert' }).tap()
  await page.getByRole('button', { name: /^Table/ }).tap()
  const grid = page.getByRole('dialog', { name: 'Table' })
  for (const cell of ['', 'Array', 'List', 'Lookup']) await type(`${cell}\n`)
  await grid.getByRole('button', { name: 'O(1)' }).tap()
  await expect(grid.getByLabel('Row 1, column 2')).toBeFocused() // the keyboard stays open
  await expect(grid.getByLabel('Row 1, column 2')).toHaveValue('$O(1)$')
  if (shots) await page.screenshot({ path: `${shots}/phone-table-${info.project.name}.png` })
  await page.setViewportSize({ width, height: 380 })
  await expect(grid.getByRole('button', { name: 'Done' })).toBeInViewport({ ratio: 1 })
  await expect(grid.getByRole('button', { name: 'Add row' })).toBeInViewport({ ratio: 1 })
  await grid.getByRole('button', { name: 'Done' }).tap()
  await expect(note.locator('.table-preview td').first()).toHaveText('Lookup')
  await note.locator('.table-preview').tap()
  await expect(grid.getByLabel('Heading, column 3')).toHaveValue('List')
  await grid.getByRole('button', { name: 'Done' }).tap()

  // Arrange by dragging with a finger.
  await page.setViewportSize({ width, height: 660 })
  await page.getByLabel('Manage').tap()
  await page.getByRole('button', { name: 'Arrange' }).tap()
  const items = page.getByRole('listitem').filter({ has: page.locator('.grip') })
  await expect(items).toHaveCount(4)
  await expect(items.nth(3)).toContainText('Compare a')
  const middle = async (n: number) => {
    const box = (await items.nth(n).locator('.grip').boundingBox())!
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const [from, to] = [await middle(3), await middle(1)]
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y - 15, { steps: 5 })
  if (shots) await page.screenshot({ path: `${shots}/arrange-${info.project.name}.png` })
  await page.mouse.up()
  await expect(items.nth(1)).toContainText('Compare a')
  await page.getByRole('button', { name: 'Done' }).tap()
  await page.setViewportSize({ width, height: 380 })

  // The course's gaps and overview fit too.
  await page.setViewportSize({ width, height: 660 })
  for (const name of ['Overview', 'Map', 'Gaps']) {
    await page.getByRole('button', { name: 'Menu', exact: true }).tap()
    await page.getByRole('navigation').getByRole('button', { name: new RegExp(`^${name}`) }).tap()
    await expect(page.getByRole('heading', { name: `CS 240 ${name}`, exact: true })).toBeVisible()
    await expect(page.locator({ Overview: '.overview dt', Map: '.map-body .concept, .canvas canvas', Gaps: '.gaps' }[name]!).first()).toBeVisible()
    if (shots) await page.screenshot({ path: `${shots}/phone-${name.split(' ').at(-1)!.toLowerCase()}-${info.project.name}.png` })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await expect(page.getByRole('button', { name: /^(Write|Read)$/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Back to Hashing' })).toBeInViewport({ ratio: 1 })
  }
  await page.getByRole('button', { name: 'Back to Hashing' }).tap()
  await page.setViewportSize({ width, height: 380 })

  // The space left above an open keyboard still fits the note and the tools.
  await page.setViewportSize({ width: width, height: 380 })
  await expect(tools).toBeInViewport({ ratio: 1 })
  await expect(note).toBeInViewport()
  for (const button of await tools.getByRole('button').all()) {
    const box = (await button.boundingBox())!
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(box.x + box.width).toBeLessThanOrEqual(width) // no scrolling sideways
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  expect(errors).toEqual([])
})

test('change and add lectures from the title', async ({ page, notesDir }) => {
  await cp('samples/CS 240 Data structures', join(notesDir, 'CS 240'), { recursive: true })
  await page.goto('/')
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  const title = page.getByLabel('Change lecture')
  const menu = page.locator('.switcher')
  await expect(title).toContainText('1 Running time')
  await title.tap()
  await menu.getByRole('button', { name: '4 Heaps' }).tap()
  await expect(title).toContainText('4 Heaps')
  await expect(note.getByText('Lecture 4: Heaps')).toBeInViewport()
  await expect(menu.getByRole('button', { name: '4 Heaps' })).toBeHidden()

  // It keeps you reading, but a new lecture is for writing.
  await page.getByRole('button', { name: 'Read', exact: true }).tap()
  await title.tap()
  await menu.getByRole('button', { name: '2 Hashing' }).tap()
  await expect(page.locator('.reading').getByText('Lecture 2: Hashing')).toBeInViewport()
  await title.tap()
  await expect(menu.getByRole('button', { name: 'New lecture' })).toBeInViewport({ ratio: 1 })
  await menu.getByRole('button', { name: 'New lecture' }).tap()
  await expect(note).toBeFocused()
  await page.keyboard.type('Tries', { delay: 40 })
  await expect(title).toContainText('6 Tries')
  await expect(note.getByText('Lecture 6: Tries')).toBeInViewport()
})

test('relate two concepts on a phone', async ({ page, notesDir }) => {
  await cp('samples/CS 240 Data structures', join(notesDir, 'CS 240'), { recursive: true })
  await page.goto('/')
  await page.getByRole('button', { name: 'Menu' }).tap()
  await page.getByRole('button', { name: 'Map', exact: true }).tap()
  await page.getByRole('button', { name: 'Relate two concepts' }).tap()
  await page.getByLabel('First concept').selectOption('Heapsort')
  await page.getByLabel('Second concept').selectOption('Priority queue')
  await expect(page.locator('.chain .concept')).toHaveText(['Heapsort', 'Heap', 'Priority queue'])
  await expect(page.locator('.canvas')).toBeInViewport({ ratio: 0.9 })
  await expect(page.locator('.chain .evidence').first()).toBeInViewport() // without scrolling
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('choose a course and then a lecture from the menu', async ({ page, notesDir }) => {
  for (const c of ['CS 240 Data structures', 'MATH 135 Proofs']) await cp(`samples/${c}`, join(notesDir, c), { recursive: true })
  await page.goto('/')
  const menu = page.getByRole('navigation')
  await page.getByRole('button', { name: 'Menu', exact: true }).tap()
  const math = menu.getByRole('button', { name: 'MATH 135 Proofs' })
  await math.tap()
  await expect(math).toHaveAttribute('aria-expanded', 'true')
  await expect(math).toBeInViewport({ ratio: 1 }) // the menu is still open
  await menu.locator('.lecture').nth(1).tap()
  await expect(menu).toBeHidden()
  await expect(page.getByLabel('Change lecture')).toContainText('MATH 135 Proofs')

  await page.getByRole('button', { name: 'Menu', exact: true }).tap()
  await menu.getByRole('button', { name: 'Search', exact: true }).tap()
  await expect(page.getByRole('button', { name: 'Read', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: /^Back to/ }).tap()
  await expect(page.getByLabel('Change lecture')).toContainText('MATH 135 Proofs')
})
