import { expect, test } from '@playwright/test'

/** Needs at least one backtest run in the backend (the UI does not start runs). */
test('the Backtests page shows past runs and their results, with no form to start one', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Open demo workspace' }).click()
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Backtests' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Backtest' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Run backtest' })).toHaveCount(0)

  await expect(page.getByText('Equity and drawdown')).toBeVisible({ timeout: 30_000 })
  const summary = page.getByRole('region', { name: 'Backtest summary' })
  await expect(summary.getByText('Trades')).toBeVisible()
  await expect(summary.getByText('Profit factor')).toBeVisible()
})
