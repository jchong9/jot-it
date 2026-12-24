import { cp } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixture.ts'

const COURSE = 'CS 240 Data structures'
const openMap = async (page: Page, notesDir: string) => {
  await cp(join('samples', COURSE), join(notesDir, COURSE), { recursive: true })
  await page.goto('/')
  await page.getByRole('button', { name: 'Map', exact: true }).click()
}
/** What the drawing brings out, once the chain has finished appearing. */
const drawn = (page: Page) => page.evaluate(() => {
  const cy = (document.querySelector('.canvas > [role=img]') as unknown as { _cyreg?: { cy: any } })?._cyreg?.cy
  if (!cy) return null
  const ids = (selector: string) => cy.nodes(selector).map((n: any) => n.id()).sort()
  return { bright: ids(':visible').filter((id: string) => !cy.getElementById(id).hasClass('dim')).length, ends: ids('.chosen'), steps: cy.edges('.step').length }
})

test('see how two concepts are related', async ({ page, notesDir }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openMap(page, notesDir)
  const panel = page.getByRole('complementary', { name: 'How are these related?' })
  const first = panel.getByLabel('First concept')
  const second = panel.getByLabel('Second concept')
  const steps = panel.locator('.chain .concept')

  await page.getByRole('button', { name: 'Relate two concepts' }).click()
  await expect(first).toBeFocused()
  await first.selectOption('AVL tree')
  await expect(second.getByRole('option', { name: 'AVL tree' })).toHaveCount(0)
  await second.selectOption('Load factor')
  await expect(panel.getByRole('status')).toHaveText('Connected in 7 steps')
  await expect(steps).toHaveText(['AVL tree', 'Binary search tree (BST)', 'Linked list', 'Chaining', 'Collision', 'Hash function', /^Hash table/, 'Load factor'])
  await expect(panel).toContainText('Chaining: resolves a collision by keeping a linked list in each slot')
  await expect.poll(() => drawn(page)).toEqual({ bright: 8, ends: ['avl tree', 'load factor'], steps: 7 })

  // Reading a line, and coming back to the same chain.
  await panel.getByRole('button', { name: /^Chaining: resolves/ }).first().click()
  await expect(page.locator('.reading').getByText('resolves a collision by keeping')).toBeInViewport()
  await page.getByRole('button', { name: 'Back to map' }).click()
  await expect(steps).toHaveCount(8)

  // The list shows only the chain too.
  await page.getByRole('button', { name: 'By lecture' }).click()
  await expect(page.locator('.tree .concept')).toHaveCount(8)
  await page.getByRole('button', { name: 'Connections', exact: true }).click()

  // Nothing joins these.
  await first.selectOption('Big O')
  await second.selectOption('Heap')
  await expect(panel.getByRole('status')).toContainText('Nothing in your notes joins these yet')

  // Practice colors can be picked out without losing what you chose.
  await page.getByRole('button', { name: /^Missed/ }).click()
  await expect(panel.getByRole('status')).toContainText('Nothing in your notes')

  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(page.getByRole('button', { name: 'Relate two concepts' })).toBeFocused()
  await expect.poll(async () => (await drawn(page))!.ends).toEqual([])
  expect(errors).toEqual([])
})

test('relate a concept from its details, by choosing on the map', async ({ page, notesDir }) => {
  await openMap(page, notesDir)
  const panel = page.getByRole('complementary', { name: 'How are these related?' })
  await page.getByRole('button', { name: 'By lecture' }).click()
  await page.getByRole('button', { name: 'Sift down' }).click()
  await page.getByRole('button', { name: 'How is this related to…' }).click()
  await expect(panel.getByLabel('Second concept')).toBeFocused()
  await page.locator('.tree').getByRole('button', { name: 'Priority queue' }).click()
  await expect(panel.locator('.chain .concept')).toHaveText(['Sift down', 'Heap', 'Priority queue'])

  // Hidden connections are offered, not silently used.
  await page.getByRole('button', { name: 'Connections', exact: true }).click()
  await page.getByLabel('Named together').uncheck()
  await expect(panel.getByRole('status')).toContainText('those are hidden')
  await panel.getByRole('button', { name: 'Show concepts named together' }).click()
  await expect(panel.locator('.chain .concept')).toHaveCount(3)

  // A name in the chain opens that concept.
  await panel.getByRole('button', { name: 'Heap', exact: true }).click()
  await expect(page.locator('.details').getByRole('heading', { name: 'Heap' })).toBeVisible()
})
