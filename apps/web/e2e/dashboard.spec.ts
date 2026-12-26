import { expect, test } from '@playwright/test'

/**
 * The XAU/USD replay engine's dashboard: a tab of its strategy (engine "xau-replay" in GET /api/v1/strategies,
 * contract section 2). Needs the backend to list that strategy with its engine.
 */
test.beforeEach(async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Open demo workspace' }).click()
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Strategies' }).click()
  await page.getByRole('row').filter({ hasText: 'XAU/USD replay' }).first().getByRole('link').click()
  await page
    .getByRole('navigation', { name: 'Strategy sections' })
    .getByRole('link', { name: 'Dashboard' })
    .click()
  await expect(page.getByTestId('stream-status')).toContainText('Live · BFF connected')
})

test('snapshot loads in under 100 ms and ticks reach the screen in under 250 ms (p95)', async ({ page }) => {
  const snapshot = page.getByTestId('health-snapshot-load')
  await expect(snapshot).toHaveAttribute('data-value', /\d/)
  expect(Number(await snapshot.getAttribute('data-value'))).toBeLessThan(100)

  // Needs the paper engine replaying: the price must move.
  const price = page.getByTestId('last-price')
  const first = await price.textContent()
  await expect.poll(async () => price.textContent(), { timeout: 30_000 }).not.toBe(first)
  const tick = page.getByTestId('health-tick-to-screen')
  await expect(tick).toHaveAttribute('data-value', /\d/)
  await page.waitForTimeout(5_000) // collect a few seconds of updates for the p95
  expect(Number(await tick.getAttribute('data-value'))).toBeLessThan(250)
})

test('view only: no speed buttons and no strategy kill switch on the page', async ({ page }) => {
  await expect(page.getByRole('group', { name: 'Replay speed' })).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('button', { name: 'Kill switch' })).toHaveCount(0)
})
