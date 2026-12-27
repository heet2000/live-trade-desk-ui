import { expect, test } from '@playwright/test'

test('protected pages send you to sign in, and a wrong password is explained', async ({ page }) => {
  await page.goto('/risk')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Email').fill('demo@xauusd-desk.dev')
  await page.getByLabel('Password').fill('not-the-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page).toHaveURL(/\/login$/)
})

test('demo sign-in opens Live trades, every page of the left rail loads, Settings signs out', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Open demo workspace' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Live paper trades' })).toBeAttached()

  const rail = page.getByRole('navigation', { name: 'Pages' })
  for (const [link, heading] of [
    ['Strategies', 'Strategies'],
    ['Backtests', 'Backtest'],
    ['Journal', 'Trade journal'],
    ['Markets', 'Instruments'],
    ['Risk', 'Risk limits'],
    ['Settings', 'Settings'],
  ] as const) {
    await rail.getByRole('link', { name: link }).click()
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
  }

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login$/)
})

test("the old frontend's addresses still lead somewhere", async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Open demo workspace' }).click()
  await expect(page).toHaveURL(/\/$/)
  for (const [from, to] of [
    ['/terminal', /\/$/],
    ['/registry', /\/strategies$/],
    ['/gold-petal', /\/strategies$/],
    ['/instruments', /\/markets$/],
    // the per-strategy chart and sub-pages were removed: old links open the strategy's rules page
    ['/s/xau-ema-trend-15m', /\/strategies\/xau-ema-trend-15m$/],
    ['/strategies/xau-ema-trend-15m/chart', /\/strategies\/xau-ema-trend-15m$/],
  ] as const) {
    await page.goto(from)
    await expect(page).toHaveURL(to)
  }
})
