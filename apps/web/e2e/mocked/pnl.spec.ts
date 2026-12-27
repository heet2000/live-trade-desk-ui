import { expect, test, type Locator, type Page } from '@playwright/test'

/** The P&L page with the API answered here: needs only this frontend (make dev or make up). */

const month = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7)
const results: Record<string, number> = {
  '01': 1240,
  '02': -310,
  '03': 480,
  '04': -1890,
  '07': 2650,
  '08': 95,
  '09': -60,
  '10': 1710,
  '11': -12480,
  '14': 15230,
  '15': -7300,
  '16': 8100,
}
const days = Object.entries(results)
  .sort(([a], [b]) => a.localeCompare(b)) // "10" is a number to JavaScript, and would come before "01"
  .map(([d, pnl]) => ({
    day: `${month}-${d}`,
    pnl,
    trades: 1,
    won: Number(pnl > 0),
    lost: Number(pnl < 0),
  }))
const sum = {
  pnl: days.reduce((a, d) => a + d.pnl, 0),
  trades: days.length,
  won: days.filter((d) => d.won).length,
  lost: days.filter((d) => d.lost).length,
}
const trades = days
  .map((d, i) => ({
    tradeKey: `gp-${String(i)}`,
    day: d.day,
    instrument: 'Gold Petal',
    contract: month,
    strategyName: ['HAB', 'MRB', 'Trend'][i % 3],
    side: i % 2 ? 'sell' : 'buy',
    qty: 3,
    unit: 'g',
    openedAt: `${d.day}T04:00:00Z`,
    entry: 12500,
    closedAt: `${d.day}T09:30:00Z`,
    exit: 12550,
    reason: d.pnl > 0 ? 'trailing_stop' : 'stop',
    costs: 15,
    pnl: d.pnl,
  }))
  .reverse()

async function open(page: Page) {
  await page.route(/\/api\//, (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/me')
      return route.fulfill({ json: { id: 1, email: 'demo@example.test', display_name: 'Demo' } })
    if (path === '/api/v1/strategies')
      return route.fulfill({
        json: [
          {
            strategyId: 'gold-petal-plan-b',
            name: 'Gold Petal Plan B',
            state: 'PAPER_TRADING',
            version: 1,
            instruments: ['MCX:GOLDPETAL'],
            timeframe: '1m',
            updatedAt: '2026-12-26T09:15:00Z',
          },
        ],
      })
    if (path === '/api/v1/strategies/gold-petal-plan-b/pnl')
      return route.fulfill({
        json: {
          strategyId: 'gold-petal-plan-b',
          currency: 'INR',
          total: sum,
          months: [{ month, ...sum }],
          days,
          trades,
        },
      })
    return route.fulfill({ status: 404, json: { detail: 'Not Found' } })
  })
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'P&L' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'P&L' })).toBeVisible()
}

/** How bright the day's background is, 0 to 255. */
const brightness = (page: Page, name: RegExp) =>
  page.getByRole('button', { name }).evaluate((el) => {
    const c = document.createElement('canvas').getContext('2d')
    if (!c) throw new Error('no canvas')
    c.fillStyle = getComputedStyle(el).backgroundColor
    c.fillRect(0, 0, 1, 1)
    const [r = 0, g = 0, b = 0] = c.getImageData(0, 0, 1, 1).data
    return 0.299 * r + 0.587 * g + 0.114 * b
  })

for (const theme of ['light', 'dark'] as const) {
  test(`a bigger profit is a darker green, a bigger loss a darker red (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await open(page)
    for (const [small, middle, big] of [
      [/: profit \+₹95,/, /: profit \+₹8,100,/, /: profit \+₹15,230,/],
      [/: loss −₹60,/, /: loss −₹7,300,/, /: loss −₹12,480,/],
    ] as const) {
      const [a, b, c] = [
        await brightness(page, small),
        await brightness(page, middle),
        await brightness(page, big),
      ]
      expect(a).toBeGreaterThan(b)
      expect(b).toBeGreaterThan(c)
    }
    await page.getByRole('button', { name: /: loss −₹7,300,/ }).click()
    const row = page.getByRole('region', { name: 'Trade history' }).locator('tbody tr')
    await expect(row).toHaveCount(1)
    const colour = (l: Locator) => l.evaluate((el) => getComputedStyle(el).color)
    expect(await colour(row.locator('td').last())).not.toBe(await colour(row.locator('td').first()))
  })
}

test('phone width: the whole month fits, and every page stays one tap away', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  const cut = await page
    .locator('.pl-cal')
    .evaluate((t) => [...t.querySelectorAll('button')].filter((b) => b.scrollWidth > b.clientWidth).length)
  expect(cut).toBe(0)
  const cal = await page.locator('.pl-cal').boundingBox()
  expect((cal?.x ?? 0) + (cal?.width ?? 999)).toBeLessThanOrEqual(390)
  const rail = page.getByRole('navigation', { name: 'Pages' })
  for (const name of [/^Live paper trade/, 'Strategies', 'P&L', 'Settings'])
    await expect(rail.getByRole('link', { name })).toBeInViewport({ ratio: 1 })
  await expect(rail.getByRole('button', { name: 'Kill switch' })).toBeInViewport({ ratio: 1 })
})
