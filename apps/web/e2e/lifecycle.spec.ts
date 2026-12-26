import { expect, test } from '@playwright/test'

/** Needs `make seed`. Read-only: opens gold's lifecycle and the journal's drift panel. */
test('gold shows its lifecycle, gates and drift', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Open demo workspace' }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Strategies' }).click()
  await page.getByText('gold-dual-regime', { exact: false }).first().click()
  await page
    .getByRole('navigation', { name: 'Strategy sections' })
    .getByRole('link', { name: 'Lifecycle and gates' })
    .click()

  await expect(page).toHaveURL(/\/strategies\/gold-dual-regime\/lifecycle$/)
  const steps = page.getByRole('list', { name: 'Lifecycle' })
  await expect(steps.locator('[aria-current="step"]')).toHaveText('Paper trading')
  await expect(steps.getByText('Live (locked)')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Gates to APPROVED' }).getByText('Profit factor')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Gates to LIVE' }).getByText('off')).toBeVisible()
  await expect(page.getByRole('table', { name: 'Audit trail' })).toContainText('Paper trading')

  await page.getByRole('link', { name: 'Drift details in the journal' }).click()
  await expect(page).toHaveURL(/\/journal\?strategyId=gold-dual-regime$/)
  await expect(page.getByRole('region', { name: 'Drift vs backtest' })).toBeVisible()
})
