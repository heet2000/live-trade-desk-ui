import { expect, test } from '@playwright/test'

/** Read-only, against the real backend: it trades Gold Petal Plan B only, and serves its rule book as a PDF. */
test('Strategies shows Gold Petal Plan B alone; a click opens its rule book', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Open demo workspace' }).click()
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Strategies' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Strategies' })).toBeVisible()

  const cards = page.getByRole('list', { name: 'Strategies' }).getByRole('listitem')
  await expect(cards).toHaveCount(1)
  await expect(cards).toContainText('gold-petal-plan-b')
  // "Open trades" is a count once the live snapshot is in
  await expect(cards.locator('dt:text-is("Open trades") + dd')).toHaveText(/^\d+$/)

  await cards.getByRole('link', { name: /^Gold Petal Plan B, / }).click()
  await expect(page).toHaveURL(/\/strategies\/gold-petal-plan-b$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Gold Petal Plan B' })).toBeVisible()
  await expect(page.getByTitle('Rules of Gold Petal Plan B (PDF)')).toBeVisible()

  const pdf = await page.request.get('/api/v1/strategies/gold-petal-plan-b/rules.pdf')
  expect(pdf.headers()['content-type']).toBe('application/pdf')
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-')

  await page.getByRole('link', { name: 'All strategies' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Strategies' })).toBeVisible()
})
