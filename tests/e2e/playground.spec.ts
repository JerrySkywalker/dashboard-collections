import { expect, test } from '@playwright/test'

test('keyboard movement, independent profiles, lock, clone, undo and delete', async ({ page }) => {
  await page.goto('/')
  const surface = page.getByTestId('dashboard-surface')
  await expect(surface).toHaveAttribute('data-app-ready', 'true')
  await expect(surface).toHaveAttribute('data-profile', 'landscape')
  const card = page.locator('[data-card-id="traffic"]')
  await page.getByRole('button', { name: 'Edit dashboard' }).click()
  const grip = card.getByRole('button', { name: /arrow keys to move/i })
  await grip.focus()
  await grip.press('ArrowDown')
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled()
  await page.getByLabel('Layout profile').selectOption('portrait')
  await expect(surface).toHaveAttribute('data-profile', 'portrait')
  await page.getByLabel('Layout profile').selectOption('landscape')
  await card.getByRole('button', { name: 'Lock position' }).click()
  await expect(grip).toHaveCount(0)
  await card.getByRole('button', { name: 'Duplicate widget' }).click()
  await expect(page.getByRole('article', { name: 'Requests' })).toHaveCount(2)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('article', { name: 'Requests' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(page.getByRole('article', { name: 'Requests' })).toHaveCount(2)
  await page.getByRole('article', { name: 'Requests' }).last().getByRole('button', { name: 'Remove widget' }).click()
  await expect(page.getByRole('article', { name: 'Requests' })).toHaveCount(1)
})

test('gallery search, add, configuration and compact no overflow', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 810 })
  await page.goto('/?theme=amoled&state=error')
  const surface = page.getByTestId('dashboard-surface')
  await expect(surface).toHaveAttribute('data-profile', 'compact')
  await page.getByRole('button', { name: 'Edit dashboard' }).click()
  await page.getByRole('button', { name: 'Add widget' }).click()
  await page.getByRole('searchbox', { name: 'Search widgets' }).fill('countdown')
  await page.getByLabel('Widget category').selectOption('operations')
  await page.getByRole('button', { name: 'Preview Countdown' }).click()
  await expect(page.getByRole('region', { name: 'Preview Countdown' })).toContainText('Synthetic preview')
  await page.getByRole('button', { name: 'Add Countdown' }).click()
  const card = page.getByRole('article', { name: 'Countdown' })
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: 'Configure widget' }).click()
  await page.getByLabel('Title').fill('Scheduled check')
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect(page.getByRole('article', { name: 'Scheduled check' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('4K, ultrawide and portrait choose appropriate profiles and show quota facts', async ({ page }) => {
  for (const { width, height, profile, density } of [
    { width: 3840, height: 2160, profile: 'ultrawide' },
    { width: 3440, height: 1440, profile: 'ultrawide' },
    { width: 1920, height: 1080, profile: 'ultrawide' },
    { width: 1080, height: 1920, profile: 'portrait' },
    { width: 430, height: 810, profile: 'compact', density: 'dense' },
    { width: 430, height: 810, profile: 'compact' },
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/?template=operations&density=' + (density ?? 'comfortable'))
    await expect(page.getByTestId('dashboard-surface')).toHaveAttribute('data-profile', profile)
    const quota = page.getByRole('article', { name: 'Capacity' })
    const facts = quota.locator('.dc-widget-summary')
    await expect(facts).toContainText('Used')
    await expect(facts).toContainText('Limit')
    await expect(facts).toContainText('Remaining')
    expect(await facts.evaluate((element) => {
      const container = element.closest('.dc-card-content')!.getBoundingClientRect()
      return element.getBoundingClientRect().bottom <= container.bottom + 1
    }), width + "x" + height + " " + (density ?? "comfortable")).toBe(true)
  }
})

test('pointer drag and resize settle with a non-overlapping grid', async ({ page }) => {
  await page.goto('/?template=operations')
  await page.getByRole('button', { name: 'Edit dashboard' }).click()
  const card = page.locator('[data-card-id="traffic"]')
  const header = card.locator('.dc-drag-handle')
  const start = (await header.boundingBox())!
  await page.mouse.move(start.x + 63, start.y + 10)
  await page.mouse.down()
  await page.mouse.move(start.x + 63, start.y + 170, { steps: 8 })
  await page.mouse.up()
  await expect.poll(async () => (await header.boundingBox())!.y).toBeGreaterThan(start.y + 90)

  const initial = (await card.boundingBox())!
  const handle = card.locator('.react-resizable-handle-se')
  await handle.scrollIntoViewIfNeeded()
  expect(await handle.evaluate(element => {
    const rect = element.getBoundingClientRect()
    return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === element
  }), 'resize handle receives pointer events').toBe(true)
  const size = (await handle.boundingBox())!
  await page.mouse.move(size.x + size.width / 2, size.y + size.height / 2)
  await page.mouse.down()
  await page.mouse.move(size.x + size.width / 2 + 100, size.y + size.height / 2 + 74, { steps: 8 })
  await page.mouse.up()
  await expect.poll(async () => (await card.boundingBox())!.width).toBeGreaterThan(initial.width + 40)
  await expect.poll(() => page.locator('[data-card-id]').evaluateAll((items) => {
    const cards = items.map((item) => item.getBoundingClientRect())
    return cards.some((a, i) => cards.slice(i + 1).some((b) =>
      a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1))
  })).toBe(false)
})
