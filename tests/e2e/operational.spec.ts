import { expect, test } from '@playwright/test'

test('selects a bounded fixture measurement and retains it through reload', async ({ page }, evidence) => {
  await page.goto('/')
  const center = page.getByRole('button', { name: 'Source Center' })
  await center.click()
  await expect(page.getByText('Dashboard Collections · Fixture · 1.0')).toBeVisible()
  await page.screenshot({ path: evidence.outputPath('fixture-source-center.png') })
  await center.click()

  await page.getByRole('button', { name: 'Edit dashboard' }).click()
  const card = page.locator('article.dc-card').filter({ has: page.getByRole('button', { name: 'Configure widget' }) }).first()
  await card.getByRole('button', { name: 'Configure widget' }).click()
  const dialog = page.getByRole('dialog', { name: 'Configure widget' })
  await dialog.getByRole('combobox', { name: 'Binding source', exact: true }).selectOption('playground')
  await dialog.getByRole('combobox', { name: 'Entity', exact: true }).selectOption('workspace')
  const measurement = dialog.getByRole('combobox', { name: 'Measurement', exact: true })
  const metricId = await measurement.locator('option:not([value=""]):not([disabled])').first().getAttribute('value')
  expect(metricId).toBeTruthy()
  await measurement.selectOption(metricId!)
  await dialog.getByRole('button', { name: 'Preview', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Preview', exact: true })).toBeEnabled()
  await expect(dialog.getByText('Available · Observed')).toBeVisible()
  await expect(dialog.getByText('Preview unavailable')).toHaveCount(0)
  await page.screenshot({ path: evidence.outputPath('fixture-binding-preview.png') })
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('article[data-binding-widget]')).toHaveCount(1)

  await page.reload()
  await expect(page.locator('article[data-binding-widget]')).toHaveCount(1)
  await page.getByRole('button', { name: 'Edit dashboard' }).click()
  await page.locator('article[data-binding-widget]').getByRole('button', { name: 'Configure widget' }).click()
  await expect(measurement).toHaveValue(metricId!)
})

test('PWA scope isolates normal routes and offline serves a cacheless unavailable page', async ({ page, context }) => {
  await page.goto('/')
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistration(location.href))).toBeUndefined()
  await page.goto('/install/')
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!
    return fetch(link.href, { cache: 'no-store' }).then(response => response.json())
  })
  expect(manifest.display).toBe('standalone')
  expect(manifest.scope).toBe('./')
  expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(['192x192', '512x512'])
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  expect(new URL(scope).pathname).toBe('/install/')
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  expect(await page.evaluate(() => caches.keys())).toEqual([])
  try {
    await context.setOffline(true)
    const response = await page.reload()
    expect(response?.status()).toBe(503)
    await expect(page.getByRole('heading', { name: 'Dashboard unavailable' })).toBeVisible()
    expect(await page.evaluate(() => caches.keys())).toEqual([])
  } finally {
    await context.setOffline(false)
  }
})
