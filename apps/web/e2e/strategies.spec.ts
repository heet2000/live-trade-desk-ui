import { expect, test } from '@playwright/test'

/** Needs make seed in the backend repo. Strategies are registered there; the UI only shows them. */
test('Strategies lists what the backend registered; a strategy opens with its rules and sub-tabs', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Open demo workspace' }).click()
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Strategies' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Strategies' })).toBeVisible()
  await expect(page.getByRole('link', { name: /New strategy|Import/ })).toHaveCount(0)

  const table = page.getByRole('table')
  await expect(table.getByRole('link', { name: /EMA trend/ })).toBeVisible()

  await table
    .getByRole('link', { name: /EMA trend/ })
    .first()
    .click()
  await expect(page).toHaveURL(/\/strategies\/xau-ema-trend-15m$/)
  await expect(page.getByRole('heading', { level: 1, name: /EMA trend/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Entry rules' })).toBeVisible()

  const sections = page.getByRole('navigation', { name: 'Strategy sections' })
  await sections.getByRole('link', { name: 'Live chart' }).click()
  await expect(page).toHaveURL(/\/chart$/)
  await expect(page.getByText('XAUUSD · 15m').first()).toBeVisible()
  await expect(page.locator('canvas').first()).toBeVisible()
  await page.getByRole('group', { name: 'Chart timeframe' }).getByRole('button', { name: '1h' }).click()
  await expect(page.getByText('XAUUSD · 1h').first()).toBeVisible()
})
