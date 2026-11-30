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
  for (const { width, height, profile } of [
    { width: 3840, height: 2160, profile: 'ultrawide' },
    { width: 3440, height: 1440, profile: 'ultrawide' },
    { width: 1920, height: 1080, profile: 'ultrawide' },
    { width: 1080, height: 1920, profile: 'portrait' },
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/?template=operations')
    await expect(page.getByTestId('dashboard-surface')).toHaveAttribute('data-profile', profile)
    const quota = page.getByRole('article', { name: 'Capacity' })
    const facts = quota.locator('.dc-widget-summary')
    await expect(facts).toContainText('Used')
    await expect(facts).toContainText('Limit')
    await expect(facts).toContainText('Remaining')
    expect(await facts.evaluate((element) => {
      const container = element.closest('.dc-card-content')!.getBoundingClientRect()
      return element.getBoundingClientRect().bottom <= container.bottom + 1
    })).toBe(true)
  }
})
