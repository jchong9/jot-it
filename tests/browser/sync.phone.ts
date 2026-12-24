import { expect, type Page } from '@playwright/test'
import { test } from './phoneApp.ts'

const shots = process.env.SHOTS
const note = (page: Page) => page.getByRole('textbox', { name: 'Note', exact: true })
const status = (page: Page, text: string) => page.getByRole('status').filter({ hasText: new RegExp(`^${text}$`) })

async function connect(page: Page) {
  await page.getByLabel('Repository').fill('me/notes')
  await page.getByLabel('Access token').fill('secret')
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
}
async function syncNow(page: Page) {
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Manage sync' }).click()
  await page.getByRole('button', { name: 'Sync now' }).click()
  await expect(page.getByText('Last synced at')).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()
}

test('two devices share notes, on and offline', async ({ browser, contextOptions, hub, phoneUrl, useHub }, info) => {
  const errors: string[] = []
  const device = async () => {
    const context = await browser.newContext({
      ...contextOptions,
      serviceWorkers: 'block', // in WebKit their requests would skip the imitation and reach the real GitHub
    })
    await useHub(context)
    const page = await context.newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => { if (/Content Security Policy/.test(m.text())) errors.push(m.text()) })
    await page.goto(phoneUrl)
    return page
  }
  const [a, b] = [await device(), await device()]
  const type = (page: Page, text: string) => page.keyboard.type(text, { delay: 30 })

  await a.getByLabel('Course name').fill('CS 240')
  await a.getByRole('button', { name: 'Create course' }).click()
  await expect(a.getByRole('heading', { name: 'Notes' })).toBeVisible()
  await note(a).click()
  await type(a, 'Stack :: last in, first out')
  await a.getByRole('button', { name: 'Menu', exact: true }).click()
  await a.getByRole('button', { name: 'Settings' }).click()
  await a.getByRole('button', { name: 'Set up sync' }).click()
  await connect(a)
  await expect(a.getByText('Last synced at')).toBeVisible()
  if (shots) await a.screenshot({ path: `${shots}/sync-${info.project.name}.png` })
  await a.getByRole('button', { name: 'Done' }).click()
  expect(hub.files['CS 240/Notes.md']).toBe('Stack :: last in, first out')

  // A new device gets everything.
  await b.getByRole('button', { name: 'Get my notes from another device' }).click()
  await b.getByLabel('Access token').fill('wrong')
  await b.getByLabel('Repository').fill('me/notes')
  await b.getByRole('button', { name: 'Connect', exact: true }).click()
  await expect(b.getByRole('alert')).toContainText('access token')
  await connect(b)
  await b.getByRole('button', { name: 'Done' }).click()
  await expect(note(b)).toContainText('last in, first out')

  // Both write while offline; both edits survive, and the cursor stays where it was.
  hub.offline = true
  await note(b).click()
  await b.keyboard.press('ControlOrMeta+Home')
  await type(b, 'Start\n')
  await note(a).click()
  await a.keyboard.press('ControlOrMeta+End')
  await type(a, '\nQueue :: first in, first out')
  await expect(status(b, 'Saved, offline')).toBeVisible({ timeout: 10_000 })
  hub.offline = false
  await syncNow(a)
  await syncNow(b)
  await syncNow(a)
  const both = 'Start\nStack :: last in, first out\nQueue :: first in, first out'
  expect(hub.files['CS 240/Notes.md']).toBe(both)
  await expect(note(a).locator('.cm-line')).toHaveText(both.split('\n'))
  await note(a).focus() // the cursor is still where it was before syncing
  await type(a, '!')
  await expect(note(a).locator('.cm-line').last()).toHaveText('Queue :: first in, first out!')
  expect(errors).toEqual([])
  await a.context().close()
  await b.context().close()
})

test('opens and saves with no connection at all', async ({ page, context, phoneUrl }, info) => {
  test.skip(info.project.name === 'iphone-app', 'This test browser can’t go offline with a service worker')
  await page.goto(phoneUrl)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.getByLabel('Course name').fill('CS 240')
  await page.getByRole('button', { name: 'Create course' }).click()
  await expect(page.getByRole('heading', { name: 'Notes' })).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await note(page).click()
  await page.keyboard.type('$$x^2$$\n```mermaid\ngraph TD\n  A --> B\n', { delay: 20 })
  await expect(status(page, 'Saved')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Read', exact: true }).click()
  await expect(page.locator('.katex')).toBeVisible()
  await expect(page.locator('.diagram svg')).toBeVisible()
})
