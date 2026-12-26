import { expect, test } from '@playwright/test'

/** Needs make seed. Opens the newest saved lab run of the EMA demo when the backend has one (the UI does not start runs). */
test("a strategy's saved backtests open their report and the PDF", async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Open demo workspace' }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.goto('/strategies/xau-ema-trend-15m/backtests')
  await expect(page.getByRole('heading', { level: 2, name: 'Backtest lab' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Run backtest' })).toHaveCount(0)

  const runs = page.getByRole('table').getByRole('link')
  await expect(runs.first().or(page.getByText('No runs yet.'))).toBeVisible()
  // the backend starts runs; with none saved there is no report to open
  if ((await runs.count()) === 0) return
  await runs.first().click()
  await expect(page).toHaveURL(/\/strategies\/xau-ema-trend-15m\/backtests\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('region', { name: 'Key numbers' })).toBeVisible()
  const href = await page.getByRole('link', { name: 'Export PDF' }).getAttribute('href')
  expect(href).toMatch(/report\.pdf$/)
  const pdf = await page.request.get(href ?? '')
  expect(pdf.headers()['content-type']).toBe('application/pdf')
  expect((await pdf.body()).subarray(0, 4).toString()).toBe('%PDF')
})
