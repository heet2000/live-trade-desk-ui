import { expect, test } from '@playwright/test'

/** Read-only, against the real backend: it trades Gold Petal Plan B only, and serves its rule book as a PDF. */
test('Strategies shows Gold Petal Plan B alone; a click opens its rule book', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Open demo workspace' }).click()
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Strategies' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Strategies' })).toBeVisible()

  const card = page.getByRole('region', { name: 'Gold Petal Plan B' })
  await expect(page.locator('.strategy')).toHaveCount(1)
  // "Open trades" is a count once the live snapshot is in
  await expect(card.locator('dt:text-is("Open trades") + dd')).toHaveText(/^\d+$/)

  await card.getByRole('button', { name: 'Read all rules' }).click()
  await card
    .getByRole('list', { name: 'Rules of Gold Petal Plan B' })
    .getByRole('link', { name: /^Read / })
    .first()
    .click()
  await expect(page).toHaveURL(/\/strategies\/gold-petal-plan-b\?rule=/)
  await expect(page.getByRole('heading', { level: 1, name: /rules$/ })).toBeVisible()
  await expect(page.getByRole('table', { name: /in one minute$/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open the PDF' })).toHaveAttribute('href', /^blob:/)

  const pdf = await page.request.get('/api/v1/strategies/gold-petal-plan-b/rules.pdf')
  expect(pdf.headers()['content-type']).toBe('application/pdf')
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-')

  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Strategies' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Strategies' })).toBeVisible()
})
