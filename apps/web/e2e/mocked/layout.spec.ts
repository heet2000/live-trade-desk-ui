import { expect, test, type Page } from '@playwright/test'

/** Small layout flaws, looked for on every page, at both widths and in both themes, with the API answered here. A new
 * page belongs in PAGES. */

const LONG_NAME = 'Gold Petal Plan B with a long name for a narrow screen'
const now = new Date().toISOString()
const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()
const month = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7)
const strategy = {
  ...{ strategyId: 'plan-b', name: LONG_NAME, state: 'PAPER_TRADING', version: 12, timeframe: '1m' },
  ...{ instruments: ['MCX:GOLDPETAL', 'MCX:GOLDM'], updatedAt: now },
}
const trade = {
  ...{ tradeKey: 'gp-1', strategyId: 'plan-b', strategyName: 'HAB', side: 'buy', qty: 3, qtyOpened: 3 },
  ...{ entry: 9800, stop: 9750, target: 9900, initialRisk: 50, openedAt: now, status: 'open' },
  ...{ statusMessage: null, history: [{ at: now, kind: 'opened', price: 9800, qty: 3 }] },
  can: { close: true, closePart: true, editLevels: true },
}
const live = {
  ...{
    asOf: now,
    currency: 'INR',
    strategiesRunning: 1,
    strategiesPaused: 0,
    feed: { status: 'offline', lastTickAt: now },
  },
  instruments: [
    {
      ...{ instrumentId: 'MCX-GOLDPETAL', name: 'Gold Petal', description: 'Gold Petal Jan, MCX' },
      ...{ exchange: 'MCX', unit: 'g', priceDecimals: 0, tickSize: 1, pointValue: 1, last: 9820 },
      ...{ changeToday: 15, lastPriceAt: now, bookedToday: 0, trades: [trade], closedToday: [] },
    },
  ],
}
const closed = {
  ...{ tradeKey: 'gp-0', day: `${month}-01`, instrument: 'Gold Petal', contract: month, strategyName: 'HAB' },
  ...{ side: 'buy', qty: 3, unit: 'g', openedAt: now, entry: 12500, closedAt: now, exit: 12550 },
  ...{ reason: 'trailing_stop', costs: 15, pnl: 15230 },
}
const total = { pnl: 15230, trades: 1, won: 1, lost: 0 }
const broker = {
  ...{ appId: 'AB12-100', redirectUri: 'http://localhost:3000/api/v1/fyers/callback', hasSecret: true },
  ...{ loggedIn: true, tokenDay: month, readOnly: true, autoSync: true, includeNifty500: true },
  ...{ syncTimes: ['16:15', '23:45'], sync: null },
}
const settings = {
  display: { timezone: 'America/New_York', theme: 'system' },
  alerts: { telegram: true, telegram_fills: true, telegram_stops: true, telegram_limits: true },
}
const answers: Record<string, unknown> = {
  '/api/auth/me': { id: 'user', email: 'demo@example.test', display_name: 'Demo', is_demo: true },
  '/api/settings': settings,
  '/api/v1/live': live,
  '/api/v1/charts': [
    {
      ...{ instrumentId: 'MCX-GOLDPETAL', name: 'Gold Petal', description: 'MCX', exchange: 'MCX' },
      ...{ priceDecimals: 0, lastDay: `${month}-01`, last: 9820, prevClose: 9800 },
    },
  ],
  '/api/v1/charts/MCX-GOLDPETAL/candles': {
    ...{ instrumentId: 'MCX-GOLDPETAL', timeframe: '5m', more: false, sessionOpen: 540, current: true },
    candles: Array.from({ length: 200 }, (_, index) => {
      const open = 9800 + Math.round(40 * Math.sin(index / 9))
      return [1_798_000_200 + index * 300, open, open + 9, open - 9, open + 4, 10]
    }),
  },
  '/api/v1/strategies': [strategy, { ...strategy, strategyId: 'plan-c', name: 'Second plan' }],
  '/api/v1/strategies/plan-b': strategy,
  '/api/v1/strategies/plan-b/rules': {
    ...{ strategyId: 'plan-b', shortName: 'Plan B', version: 12 },
    rules: ['HAB', 'Trend Trade'].map((name, index) => ({
      ...{ name, longName: `The long name of ${name}`, strategyName: name, chapter: index + 2 },
      ...{ idea: 'One short sentence about it.', sides: ['buy', 'sell'], opensAt: null },
      summary: [{ label: 'Stop', text: 'Trails' }],
      facts: [{ label: 'Entry', text: 'A five minute candle closes above the highest price of the hour.' }],
    })),
    chapters: [{ number: 1, title: 'The plan', page: 1 }],
  },
  '/api/v1/strategies/plan-b/pnl': {
    ...{ strategyId: 'plan-b', currency: 'INR', total },
    ...{ months: [{ month, ...total }], days: [{ day: `${month}-01`, ...total }] },
    rules: [{ month, strategyName: 'HAB', ...total }],
  },
  '/api/v1/strategies/plan-b/trades': { trades: [closed], nextCursor: 'older' },
  '/api/v1/risk': {
    ...{ dailyLossPercent: 3, maxDrawdownPercent: null, maxOpenTrades: 4, trendRiskPercent: null },
    account: {
      ...{ value: 98500, lostToday: 1500, lostTodayPercent: 1.5, drawdown: 2000, drawdownPercent: 1.99 },
      ...{ openTrades: 1, heldBack: 'the daily loss limit was reached', engineRunning: true },
    },
  },
  '/api/v1/health': {
    ...{ status: 'warning', checkedAt: now },
    parts: [
      ...[{ key: 'database', name: 'Database', status: 'ok', message: 'It answers.', lastSeen: null }],
      {
        ...{ key: 'queue', name: 'Price history queue', status: 'warning', lastSeen: now },
        message: 'An update failed and is tried again soon.',
      },
    ],
    numbers: {
      ...{ requests: 120000, failedRequests: 3, requestP95Ms: 41.6, queryP95Ms: 2400, openPages: 2 },
      ...{ engineStepMs: 12, lastPriceAgeS: 1, pricesWaiting: 0, jobsWaiting: 1, jobsGivenUp: 0 },
      ...{ oldestJobS: 7300, alertsLost: 0, taskRestarts: 0 },
    },
    priceFeed: { opensAt: hoursAgo(5), closesAt: hoursAgo(-9), drops: [hoursAgo(1)], staleAfterS: 10 },
  },
  '/api/v1/fyers/gaps': [
    {
      ...{ name: 'SILVER', description: 'Silver', first: '2020-01-01', last: '2026-01-02' },
      ...{ missing: ['2025-12-22', '2025-12-23', '2025-12-24'], missingCount: 12, early: [], earlyCount: 0 },
    },
  ],
  '/api/v1/activity/day': {
    ...{ day: `${month}-01`, previousDay: `${month}-01` },
    groups: [
      {
        ...{ kind: 'stop_moved', actor: 'demo@example.test', count: 12, times: [now, now] },
        message: 'Buy 3 g: stop moved from 9,700.00 to 9,750.00',
      },
    ],
  },
  '/api/v1/fyers': broker,
  '/api/v1/fyers/datasets': {
    ...{ folder: '/data', nifty500: [], nifty500Counts: { current: 499, stale: 1 } },
    base: [
      ...[{ name: 'MCX-GOLDPETAL', kind: 'future', description: 'Gold Petal', state: 'current', last: now }],
      ...[
        { name: 'NSE-NIFTY50-INDEX', kind: 'index', description: 'Nifty 50', state: 'missing', last: null },
      ],
    ],
  },
  '/api/v1/drawings': [],
}
const PAGES = ['/', '/strategies', '/strategies/plan-b', '/pnl', '/desk', '/settings', '/login']

async function open(page: Page, path: string) {
  await page.routeWebSocket(/\/api\/v1\/ws/, () => undefined)
  await page.route(/\/api\//, (route) => {
    const asked = new URL(route.request().url()).pathname
    if (asked === '/api/auth/me' && path === '/login') return route.fulfill({ status: 401, json: {} })
    return asked in answers
      ? route.fulfill({ json: answers[asked] })
      : route.fulfill({ status: 404, json: { detail: 'Not Found' } })
  })
  await page.goto(path)
  await expect(page.locator('h1').first()).toBeVisible()
  await expect(page.locator('.skeleton')).toHaveCount(0)
}

/** What looks wrong in a page, in words: the list is empty when nothing does. */
const flaws = (page: Page) =>
  page.evaluate(() => {
    /** The least room between a control's text and its edge. */
    const ROOM = 4
    const found: string[] = []
    const shown = (element: Element) => {
      const { width, height } = element.getBoundingClientRect()
      return width > 1 && height > 1 && getComputedStyle(element).visibility === 'visible'
    }
    const label = (element: Element) => {
      const [words = ''] = [element.textContent, element.getAttribute('aria-label')]
        .map((text) => text?.trim())
        .filter(Boolean)
      return `${element.tagName.toLowerCase()}.${element.getAttribute('class') ?? ''} "${words.slice(0, 30)}"`
    }
    const pixels = (value: string) => Number.parseFloat(value) || 0

    if (document.documentElement.scrollWidth > window.innerWidth) found.push('the page scrolls sideways')

    for (const select of document.querySelectorAll('select')) {
      const style = getComputedStyle(select)
      if (
        style.appearance !== 'none' ||
        !style.backgroundImage.includes('gradient') ||
        pixels(style.paddingRight) < 32
      )
        found.push(`no room for the arrow: ${label(select)}`)
    }

    const controls = [
      ...document.querySelectorAll('button, input, select, textarea, a[class], .chip'),
    ].filter(shown)
    for (const control of controls) {
      const style = getComputedStyle(control)
      const boxed = pixels(style.borderLeftWidth) > 0 || style.backgroundColor !== 'rgba(0, 0, 0, 0)'
      const edge = control.getBoundingClientRect()
      const cut = control.scrollWidth > control.clientWidth + 1 && style.textOverflow !== 'ellipsis'
      // an address can be longer than a phone is wide
      const tooShort = control instanceof HTMLInputElement && control.value !== '' && window.innerWidth > 1000
      if (cut && (tooShort || !control.matches('input, .switch')))
        found.push(`text cut off: ${label(control)}`)
      if (!boxed) continue
      const text = document.createTreeWalker(control, NodeFilter.SHOW_TEXT)
      while (text.nextNode()) {
        if (!text.currentNode.textContent?.trim() || control instanceof HTMLSelectElement) continue
        const range = document.createRange()
        range.selectNodeContents(text.currentNode)
        const words = range.getBoundingClientRect()
        if (words.width && (words.left - edge.left < ROOM || edge.right - words.right < ROOM))
          found.push(`text at the edge: ${label(control)}`)
      }
    }

    // the words of the page begin and end inside it, not at its edge
    const main = document.querySelector('main')
    const words = main && document.createTreeWalker(main, NodeFilter.SHOW_TEXT)
    while (main && words?.nextNode()) {
      const parent = words.currentNode.parentElement
      if (
        !words.currentNode.textContent?.trim() ||
        !parent ||
        !shown(parent) ||
        parent.closest('svg, table, .live-tabs, .screen-reader-only')
      )
        continue
      const range = document.createRange()
      range.selectNodeContents(words.currentNode)
      const { left, right, width } = range.getBoundingClientRect()
      const page = main.getBoundingClientRect()
      if (width > 1 && (left - page.left < 2 * ROOM || page.right - right < 2 * ROOM))
        found.push(`text at the edge of the page: ${label(parent)}`)
    }

    // two controls on top of each other: one of them cannot be pressed
    const buttons = controls.filter((control) => control.matches('button, input, select, textarea'))
    buttons.forEach((first, index) => {
      const one = first.getBoundingClientRect()
      for (const second of buttons.slice(index + 1)) {
        if (first.contains(second) || second.contains(first)) continue
        if (first.closest('nav') !== second.closest('nav')) continue // the phone's bar floats over the page
        const two = second.getBoundingClientRect()
        const wide = Math.min(one.right, two.right) - Math.max(one.left, two.left)
        const high = Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top)
        if (wide > 1 && high > 1) found.push(`on top of each other: ${label(first)} and ${label(second)}`)
      }
    })
    return found
  })

test('a button on Live looks as its kind does everywhere', async ({ page }) => {
  await open(page, '/')
  const kill = page.getByRole('button', { name: 'Kill switch' })
  const look = async () =>
    kill.evaluate((element) => {
      const { paddingLeft, borderTopWidth, backgroundColor, color, height } = getComputedStyle(element)
      return { paddingLeft, borderTopWidth, backgroundColor, color, height }
    })
  const onLive = await look()
  await open(page, '/pnl')
  expect(await look()).toEqual(onLive)
})

for (const width of [1440, 834, 390])
  for (const colorScheme of ['light', 'dark'] as const)
    test(`at ${String(width)} px in ${colorScheme} no page has a layout flaw`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.emulateMedia({ colorScheme })
      for (const path of PAGES) {
        await open(page, path)
        if (process.env.SHOTS)
          await page.screenshot({
            path: `${process.env.SHOTS}/${path.replaceAll('/', '_')}-${String(width)}-${colorScheme}.png`,
            fullPage: true,
          })
        expect.soft(await flaws(page), path).toEqual([])
      }
    })
