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
  .sort(([first], [second]) => first.localeCompare(second)) // "10" is a number to JavaScript, and would come before "01"
  .map(([dayOfMonth, pnl]) => ({
    day: `${month}-${dayOfMonth}`,
    pnl,
    trades: 1,
    won: Number(pnl > 0),
    lost: Number(pnl < 0),
  }))
const sum = {
  pnl: days.reduce((sum, day) => sum + day.pnl, 0),
  trades: days.length,
  won: days.filter((day) => day.won).length,
  lost: days.filter((day) => day.lost).length,
}
const trades = days
  .map((day, index) => ({
    tradeKey: `gp-${String(index)}`,
    day: day.day,
    instrument: 'Gold Petal',
    contract: month,
    strategyName: ['HAB', 'MRB', 'Trend'][index % 3],
    side: index % 2 ? 'sell' : 'buy',
    qty: 3,
    unit: 'g',
    openedAt: `${day.day}T04:00:00Z`,
    entry: 12500,
    closedAt: `${day.day}T09:30:00Z`,
    exit: 12550,
    reason: day.pnl > 0 ? 'trailing_stop' : 'stop',
    costs: 15,
    pnl: day.pnl,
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
        },
      })
    if (path === '/api/v1/strategies/gold-petal-plan-b/trades') {
      const day = new URL(route.request().url()).searchParams.get('day')
      return route.fulfill({
        json: { trades: trades.filter((trade) => !day || trade.day === day), nextCursor: null },
      })
    }
    return route.fulfill({ status: 404, json: { detail: 'Not Found' } })
  })
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'P&L' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'P&L' })).toBeVisible()
}

/** How far the day's background is from the page's, 0 to 441. */
const strength = (page: Page, name: RegExp) =>
  page.getByRole('button', { name }).evaluate((element) => {
    const context = document.createElement('canvas').getContext('2d')
    if (!context) throw new Error('no canvas')
    const panel = element.closest('.panel')
    if (!panel) throw new Error('the day is on no panel')
    const colour = (...layers: Element[]) => {
      for (const layer of layers) {
        context.fillStyle = getComputedStyle(layer).backgroundColor
        context.fillRect(0, 0, 1, 1)
      }
      return [...context.getImageData(0, 0, 1, 1).data]
    }
    const own = colour(panel, element)
    return Math.hypot(...colour(panel).map((value, channel) => value - (own[channel] ?? 0)))
  })

for (const theme of ['light', 'dark'] as const) {
  test(`a bigger profit is a stronger green, a bigger loss a stronger red (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await open(page)
    for (const [small, middle, big] of [
      [/: profit \+₹95,/, /: profit \+₹8,100,/, /: profit \+₹15,230,/],
      [/: loss −₹60,/, /: loss −₹7,300,/, /: loss −₹12,480,/],
    ] as const) {
      const [weakest, medium, strongest] = [
        await strength(page, small),
        await strength(page, middle),
        await strength(page, big),
      ]
      expect(weakest).toBeGreaterThan(0)
      expect(medium).toBeGreaterThan(weakest)
      expect(strongest).toBeGreaterThan(medium)
    }
    await page.getByRole('button', { name: /: loss −₹7,300,/ }).click()
    const row = page.getByRole('region', { name: 'Trade history' }).locator('tbody tr')
    await expect(row).toHaveCount(1)
    const colour = (locator: Locator) => locator.evaluate((element) => getComputedStyle(element).color)
    expect(await colour(row.locator('td').last())).not.toBe(await colour(row.locator('td').first()))
  })
}

test('phone width: the whole month fits, and every page stays one tap away', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  const cut = await page
    .locator('.pnl-calendar')
    .evaluate(
      (table) =>
        [...table.querySelectorAll('button')].filter((button) => button.scrollWidth > button.clientWidth)
          .length,
    )
  expect(cut).toBe(0)
  const calendar = await page.locator('.pnl-calendar').boundingBox()
  expect((calendar?.x ?? 0) + (calendar?.width ?? 999)).toBeLessThanOrEqual(390)
  const rail = page.getByRole('navigation', { name: 'Pages' })
  for (const name of ['Live', 'Strategies', 'P&L', 'Health', 'Settings'])
    await expect(rail.getByRole('link', { name })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Kill switch' })).toBeInViewport({ ratio: 1 })
})
