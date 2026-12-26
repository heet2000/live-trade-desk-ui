import { expect, test } from '@playwright/test'

/** Gold Petal Plan B: a strategy with engine "gold-petal" in GET /api/v1/strategies (contract section 2). */
test('the Gold Petal engine tab shows the engine state, the account and the results', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Open demo workspace' }).click()
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Strategies' }).click()
  await page.getByRole('row').filter({ hasText: 'Gold Petal engine' }).first().getByRole('link').click()
  await page
    .getByRole('navigation', { name: 'Strategy sections' })
    .getByRole('link', { name: 'Engine' })
    .click()

  await expect(page).toHaveURL(/\/strategies\/[a-z0-9-]+\/engine$/)
  await expect(page.getByRole('heading', { name: 'Gold Petal · paper trading' })).toBeVisible()
  await expect(page.getByText(/paper money only, no real orders/)).toBeVisible()
  await expect(page.getByTestId('feed-state')).toHaveText(
    /Live|Market closed|Engine offline|FYERS login needed|Loading history|Price feed stale|Starting|Turned off|Error/,
  )
  await expect(page.getByRole('heading', { name: 'Closed trades' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Results' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pause new entries' })).toHaveCount(0)
})
