import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixture.ts'

const errorsOf = (page: Page) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

test('search every course and come back to the results', async ({ page, notesDir }) => {
  const errors = errorsOf(page)
  await Promise.all(['CS 240', 'MATH 135'].map((c) => mkdir(join(notesDir, c))))
  await writeFile(join(notesDir, 'CS 240', 'Notes.md'), `# Lecture 1: Hashing\nHash table :: maps keys\n\n${'filler\n'.repeat(80)}\n- [[Hash table]]s need memory\n`)
  await writeFile(join(notesDir, 'MATH 135', 'Logic.md'), `${'words\n'.repeat(80)}\n\`\`\`\ntable[hash]\n\`\`\`\n`)
  await page.goto('/')
  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  await note.click()
  await page.keyboard.type('Just typed about a hash table\n\n')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  const box = page.getByLabel('Search all your notes')
  await expect(box).toBeFocused()
  await page.keyboard.type('table hash')
  await expect(page.getByRole('status').filter({ hasText: 'results' })).toHaveText('4 results')
  await expect(page.locator('.search h2')).toHaveText(['CS 240', 'MATH 135'])
  await expect(page.locator('.result').first()).toContainText('Hash table: maps keys')
  await expect(page.locator('.result mark').first()).toHaveText('Hash')
  await expect(page.locator('.search')).not.toContainText('[[')

  // Results open at their place, even in another course, and lead back.
  await page.locator('.result').last().click()
  await expect(page.locator('.reading pre')).toBeInViewport()
  await expect(page.getByRole('heading', { name: 'Logic' })).toBeVisible()
  await page.getByRole('button', { name: 'Back to search' }).click()
  await expect(box).toHaveValue('table hash')
  await expect(page.locator('.result')).toHaveCount(4)
  await page.keyboard.type('zebra') // the old search is selected, ready to be replaced
  await expect(page.getByText('Nothing in your notes has “zebra”.')).toBeVisible()

  // Leaving goes to where the search was started, not to the last result.
  await expect(page.getByRole('button', { name: 'Read', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Back to Hashing' }).click()
  await expect(note).toContainText('Just typed about a hash table')
  await expect(page.getByRole('button', { name: 'Write', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'MATH 135' }).click()
  await page.getByRole('button', { name: 'Gaps' }).click()
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Back to gaps' })).toBeVisible()
  await box.press('Escape') // clears the words first
  await expect(box).toHaveValue('')
  await box.press('Escape')
  await expect(page.locator('.gaps')).toBeVisible()
  await page.getByRole('button', { name: 'Search', exact: true }).click()

  // Choosing a course leaves the search.
  await page.getByRole('button', { name: 'CS 240' }).click()
  await expect(note).toBeVisible()
  expect(errors).toEqual([])
})

test('explore the map', async ({ page, notesDir }) => {
  const errors = errorsOf(page)
  const file = join(notesDir, 'CS 240', 'Notes.md')
  await mkdir(join(notesDir, 'CS 240'))
  await writeFile(file, [
    '# Lecture 1: Hashing', 'Hash table :: maps keys with a [[hash function]]', 'Chaining :: one list per slot of a hash table', 'B-tree :: wide tree', '',
    ...Array(60).fill('filler'), '', '# Lecture 2: Trees', 'Heap :: tree with the best on top', '! A heap can be stored like a [[hash table]], in an array', ''].join('\n'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Map', exact: true }).click()
  const details = page.locator('.details')
  const nodes = () => page.evaluate(() => {
    const cy = (document.querySelector('.canvas > [role=img]') as unknown as { _cyreg?: { cy: any } })?._cyreg?.cy
    return cy ? Object.fromEntries(cy.nodes().map((n: any) => [n.id(), n.renderedPosition()])) as Record<string, { x: number; y: number }> : {}
  })
  await expect.poll(async () => Object.keys(await nodes()).sort()).toEqual(['chaining', 'hash function', 'hash table', 'heap'])
  await expect(page.locator('.alone')).toContainText('B-tree')

  // Click a concept on the drawing.
  const at = (await nodes())['heap']!
  await page.locator('.canvas > [role=img]').click({ position: at })
  await expect(details.getByRole('heading', { name: 'Heap' })).toBeVisible()
  await expect(details).toContainText('A heap can be stored like a hash table')
  await details.getByRole('button', { name: /^A heap can be stored/ }).click()
  await expect(page.locator('.reading').getByText('A heap can be stored')).toBeInViewport()
  await expect(page.locator('.sidebar [aria-current="true"]')).toContainText('Trees')
  await page.getByRole('button', { name: 'Back to map' }).click()
  await expect(details.getByRole('heading', { name: 'Heap' })).toBeVisible()

  // Define a concept that was only linked.
  await details.getByRole('button', { name: 'Hash table', exact: true }).click()
  await details.getByRole('button', { name: 'hash function', exact: true }).first().click()
  await details.getByLabel('What does “hash function” mean?').fill('key to index')
  await details.getByRole('button', { name: 'Save definition' }).click()
  await expect(details.locator('.meaning')).toContainText('key to index')
  await expect.poll(() => readFile(file, 'utf8')).toContain('hash function :: key to index')
  await page.keyboard.press('Escape')
  await expect(details).toHaveCount(0)

  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/map.png` })

  // Leave out what was only named together.
  await page.getByLabel('Named together').uncheck()
  await expect(page.locator('.alone')).toContainText('Chaining')
  await page.getByLabel('Named together').check()

  // The outline has the same concepts, and works from the keyboard.
  await page.getByRole('button', { name: 'By lecture' }).click()
  await expect(page.locator('.tree .concept')).toHaveCount(5)
  await page.getByLabel('Find a concept').fill('hash')
  await expect(page.locator('.tree .concept')).toHaveText(['Hash table', 'hash function'])
  await page.keyboard.press('Enter')
  await expect(details.getByRole('heading', { name: 'Hash table' })).toBeVisible()
  await page.getByLabel('Lecture', { exact: true }).selectOption({ label: 'Lecture 2: Trees' })
  await expect(page.locator('.tree .concept')).toHaveText(['Heap'])
  await page.getByRole('button', { name: /^Lecture 2: Trees 1/ }).click()
  await expect(page.locator('.tree .concept')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('a mistake in the app never leaves an empty page', async ({ page }) => {
  await page.route('**/api/courses', (route) => route.fulfill({ json: [{ name: 'Broken', notes: [{ name: 'A', lectures: [], concepts: [] }, { name: 'B', concepts: [] }] }] }))
  await page.route('**/api/courses/Broken/notes/A', (route) => route.fulfill({ json: { text: '', version: '1' } }))
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Your saved notes are not affected')
  await expect(page.getByRole('button', { name: 'Reload' })).toBeVisible()
})

test('going back from a search keeps your place', async ({ page, notesDir }) => {
  await mkdir(join(notesDir, 'CS 240'))
  await writeFile(join(notesDir, 'CS 240', 'Notes.md'), `# Lecture 1: Hashing\n${'filler\n'.repeat(80)}\n# Lecture 2: Heaps\nHalfway down\n${'filler\n\n'.repeat(80)}`)
  await page.goto('/')
  const search = page.getByRole('button', { name: 'Search', exact: true })
  const back = page.getByRole('button', { name: /^Back to/ })
  const editor = page.locator('.cm-scroller')
  const halfway = page.getByText('Halfway down')

  // Scrolled away from the cursor, which stays where it was.
  await editor.evaluate((e) => { e.scrollTop = 0 })
  await page.getByRole('textbox', { name: 'Note', exact: true }).click({ position: { x: 60, y: 60 } })
  const cursor = await page.evaluate(() => localStorage.getItem('note-organizer:places'))
  await page.mouse.wheel(0, 1700) // lines are only drawn when near
  await halfway.scrollIntoViewIfNeeded()
  await expect(halfway).toBeInViewport()
  await search.click()
  await back.click()
  await expect(halfway).toBeInViewport()
  expect(await page.evaluate(() => localStorage.getItem('note-organizer:places'))).toBe(cursor)

  await page.getByRole('button', { name: 'Read', exact: true }).click()
  await page.locator('.reading').evaluate((e) => { e.scrollTop = 0 })
  const read = page.locator('.reading').getByText('Halfway down')
  await read.scrollIntoViewIfNeeded()
  await search.click()
  await back.click()
  await expect(page.locator('.reading')).toBeVisible()
  await expect(read).toBeInViewport()
})

test('fold the open course away', async ({ page, notesDir }) => {
  await Promise.all(['CS 240', 'MATH 135'].map((c) => mkdir(join(notesDir, c))))
  await writeFile(join(notesDir, 'CS 240', 'Notes.md'), '# Lecture 1: Hashing\n')
  await writeFile(join(notesDir, 'MATH 135', 'Logic.md'), '# Lecture 1: Sets\n')
  await page.goto('/')
  const [cs, math] = ['CS 240', 'MATH 135'].map((name) => page.getByRole('button', { name }))
  const lecture = page.getByRole('button', { name: '1 Hashing' })
  await expect(lecture).toBeVisible()
  await cs!.click()
  await expect(cs!).toHaveAttribute('aria-expanded', 'false')
  await expect(lecture).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Note', exact: true })).toContainText('Hashing')
  await cs!.click()
  await expect(lecture).toBeVisible()
  await math!.click()
  await expect(cs!).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('button', { name: '1 Sets' })).toBeVisible()
})

test('courses slide into place, without reopening a folded one', async ({ page, notesDir }) => {
  await Promise.all(['CS 240', 'MATH 135'].map((c) => mkdir(join(notesDir, c))))
  await writeFile(join(notesDir, 'CS 240', 'Notes.md'), '# Lecture 1: Hashing\n')
  await writeFile(join(notesDir, 'MATH 135', 'Logic.md'), '# Lecture 1: Sets\n')
  await page.goto('/')
  await expect(page.getByRole('button', { name: '1 Hashing' })).toBeVisible()
  /** What the sidebar and title show in every frame after choosing a course. */
  const framesAfter = (name: string) => page.evaluate(async (name) => {
    const row = [...document.querySelectorAll<HTMLElement>('.course')].find((e) => e.textContent!.includes(name))!
    const frames: { top: number; open: string; title: string; note: string }[] = []
    const start = performance.now()
    row.click()
    while (performance.now() - start < 400) {
      await new Promise(requestAnimationFrame)
      frames.push({
        top: row.getBoundingClientRect().top, open: document.querySelector('.course[aria-expanded="true"]')?.textContent ?? '',
        title: document.querySelector('header .in-course')?.textContent ?? '', note: document.querySelector('.cm-line')?.textContent ?? '',
      })
    }
    return frames
  }, name)

  const opening = await framesAfter('MATH 135')
  const tops = opening.map((f) => f.top)
  expect(new Set(tops.map(Math.round)).size).toBeGreaterThan(3) // it moves there, rather than jumping
  for (const f of opening) expect(f.note.includes('Sets')).toBe(f.open === 'MATH 135')
  await framesAfter('MATH 135')
  const opens = (await framesAfter('CS 240')).map((f) => f.open)
  expect(opens).not.toContain('MATH 135')
  expect(opens.at(-1)).toBe('CS 240')
})

test('study screens lead back to the note, and what can be pressed looks it', async ({ page, notesDir }) => {
  await cp('samples/CS 240 Data structures', join(notesDir, 'CS 240'), { recursive: true })
  await cp('samples/MATH 135 Proofs', join(notesDir, 'MATH 135'), { recursive: true })
  await page.goto('/')
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true })
  const modes = page.getByRole('button', { name: /^(Write|Read)$/ })
  /** Everything to press that doesn't show a pointer. */
  const unclear = () => page.evaluate(() => [...document.querySelectorAll<HTMLButtonElement>('button, select, summary, input[type=checkbox], label:has(input[type=checkbox])')]
    .filter((e) => e.checkVisibility() && !e.disabled && getComputedStyle(e).cursor !== 'pointer' && !e.matches('.grip')).map((e) => e.outerHTML.slice(0, 80)))

  await button('Read').click()
  await button('4 Heaps').click()
  await expect(page.locator('.reading').getByText('Lecture 4: Heaps')).toBeInViewport()
  for (const name of [/^Overview/, /^Map/, /^Practice/, /^Gaps/]) {
    await page.getByRole('navigation').getByRole('button', { name }).click()
    await expect(button('Back to Heaps')).toBeVisible()
    await expect(modes).toHaveCount(0)
    expect(await unclear()).toEqual([])
  }
  await button('Back to Heaps').click()
  await expect(button('Read')).toHaveAttribute('aria-pressed', 'true') // as it was left
  await expect(page.locator('.reading').getByText('Lecture 4: Heaps')).toBeInViewport()

  // Not in another course, where you haven't been in a note, nor on returning from it.
  const back = page.getByRole('button', { name: /^Back to/ })
  await page.getByRole('navigation').getByRole('button', { name: /^Gaps/ }).click()
  await expect(back).toBeVisible()
  await button('MATH 135').click()
  await expect(button('MATH 135')).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('heading', { name: 'Gaps', exact: true })).toBeVisible()
  await expect(page.locator('header .status')).toHaveCount(0) // there is no note here to be saved
  await expect(back).toHaveCount(0)
  await page.getByRole('navigation').getByRole('button', { name: /^Map/ }).click()
  await expect(back).toHaveCount(0)
  await button('CS 240').click()
  await expect(button('CS 240')).toHaveAttribute('aria-expanded', 'true')
  await expect(back).toHaveCount(0)
  await button('MATH 135').click()
  await button('1 Logic').click()
  await expect(page.getByRole('textbox', { name: 'Note', exact: true })).toContainText('Lecture 1: Logic')

  await page.getByRole('textbox', { name: 'Note', exact: true }).click()
  await page.keyboard.press('ControlOrMeta+f')
  await expect(page.getByLabel('Whole words')).toBeVisible()
  expect(await unclear()).toEqual([])
})
