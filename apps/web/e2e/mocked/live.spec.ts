import { expect, test, type Page, type WebSocketRoute } from '@playwright/test'

/**
 * Live trades with the API answered here (page.route and page.routeWebSocket): needs only this frontend
 * (make dev or make up), not the backend. Shapes from docs/api/backend-contract.md, sections 3 and 4.
 */

const trade = {
  tradeKey: 'gp-1',
  strategyId: 'gold-petal-plan-b',
  strategyName: 'HAB',
  side: 'buy',
  qty: 3,
  qtyOpened: 3,
  entry: 9800,
  stop: 9750,
  target: 9900,
  initialRisk: 50,
  openedAt: new Date().toISOString(),
  status: 'open',
  statusMessage: null,
  history: [{ at: new Date().toISOString(), kind: 'opened', price: 9800, qty: 3 }],
  can: { close: true, closePart: true, editLevels: true },
}

const gold = (last: number, trades: unknown[], closedToday: unknown[] = []) => ({
  instrumentId: 'MCX-GOLDPETAL',
  name: 'Gold Petal',
  description: 'Gold Petal Jan, MCX',
  exchange: 'MCX',
  unit: 'g',
  priceDecimals: 0,
  tickSize: 1,
  pointValue: 1,
  last,
  changeToday: 15,
  lastPriceAt: new Date().toISOString(),
  bookedToday: 0,
  trades,
  closedToday,
})

const snapshot = (instruments: unknown[]) => ({
  asOf: new Date().toISOString(),
  currency: 'INR',
  feed: { status: 'live', lastTickAt: new Date().toISOString() },
  strategiesRunning: 2,
  instruments,
})

const listed = (
  instrumentId: string,
  name: string,
  exchange: string,
  priceDecimals: number,
  last: number,
) => ({
  instrumentId,
  name,
  description: exchange,
  exchange,
  priceDecimals,
  lastDay: '2026-12-24',
  last,
  prevClose: last - 100,
})
const charts = [
  listed('MCX-GOLDPETAL', 'Gold Petal', 'MCX', 0, 9820),
  listed('NSE-NIFTY50-INDEX', 'Nifty 50', 'NSE', 2, 24100),
]
const minutes: Record<string, number> = {
  '1m': 1,
  '2m': 2,
  '3m': 3,
  '5m': 5,
  '10m': 10,
  '15m': 15,
  '30m': 30,
}
/** 300 candles that go up and down, the newest one now. */
const candles = (query: URLSearchParams) => {
  const step = (minutes[query.get('timeframe') ?? ''] ?? 60) * 60
  const end = Math.floor((Number(query.get('before')) || Date.now() / 1000) / step) * step
  const price = (index: number) => 9800 + Math.round(60 * Math.sin(index / 17) + 15 * Math.sin(index / 3))
  return {
    instrumentId: '',
    timeframe: query.get('timeframe'),
    candles: Array.from({ length: 300 }, (_, index) => {
      const [open, close] = [price(index), price(index + 1)]
      return [
        end - (299 - index) * step,
        open,
        Math.max(open, close) + 5,
        Math.min(open, close) - 5,
        close,
        10 + (index % 9),
      ]
    }),
    more: false,
    sessionOpen: 540,
    current: true,
  }
}

/** An action's answer: by default 202 accepted. `delay` holds it back, to click again while it is on its way. */
interface Answer {
  status: number
  json: unknown
  delay?: number
}

async function signedIn(
  page: Page,
  live: unknown,
  status = 200,
  answer: (method: string, path: string) => Answer | undefined = () => undefined,
  onConnection: (webSocket: WebSocketRoute) => (operation: string) => void = () => () => undefined,
) {
  const posts: { method: string; url: string; body: unknown; key: string | null }[] = []
  let socket: WebSocketRoute | null = null
  let seq = 0
  const tickSeq: Record<string, number> = {}
  const sent: Record<string, unknown[]> = {}
  const sendTicks = (type: 'snapshot' | 'delta', ticks: unknown[], instrumentId = 'MCX-GOLDPETAL') => {
    const sequence = (tickSeq[instrumentId] ?? 0) + 1
    tickSeq[instrumentId] = sequence
    if (type === 'delta') (sent[instrumentId] ??= []).push(...ticks)
    const data = { instrumentId, ticks }
    socket?.send(JSON.stringify({ ch: `ticks:${instrumentId}`, seq: sequence, type, at: Date.now(), data }))
  }
  await page.routeWebSocket(/\/api\/v1\/ws/, (webSocket) => {
    socket = webSocket
    const onOperation = onConnection(webSocket)
    webSocket.onMessage((raw) => {
      const message = JSON.parse(String(raw)) as { op: string; channels?: string[] }
      onOperation(message.op)
      if (message.op === 'subscribe' && message.channels?.includes('live:summary') && status === 200)
        webSocket.send(
          JSON.stringify({ ch: 'live:summary', seq: ++seq, type: 'snapshot', at: Date.now(), data: live }),
        )
      if (message.op === 'subscribe')
        for (const ch of message.channels ?? [])
          if (ch.startsWith('ticks:')) {
            const id = ch.slice('ticks:'.length)
            sendTicks('snapshot', sent[id] ?? [], id) // the last ticks, as the backend does
          }
    })
  })
  await page.route(/\/api\//, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/auth/me')
      return route.fulfill({ json: { id: 1, email: 'demo@example.test', display_name: 'Demo' } })
    if (path === '/api/v1/live')
      return route.fulfill({ status, json: status === 200 ? live : { detail: 'Not Found' } })
    if ((request.method() === 'POST' || request.method() === 'PATCH') && path.startsWith('/api/v1/live/')) {
      posts.push({
        method: request.method(),
        url: path,
        body: request.postDataJSON(),
        key: await request.headerValue('Idempotency-Key'),
      })
      const reply = answer(request.method(), path) ?? { status: 202, json: { accepted: ['gp-1'] } }
      if (reply.delay) await new Promise((resolve) => setTimeout(resolve, reply.delay))
      return route.fulfill({ status: reply.status, json: reply.json })
    }
    if (path === '/api/v1/charts') return route.fulfill({ json: charts })
    if (path.startsWith('/api/v1/charts/'))
      return route.fulfill({ json: candles(new URL(request.url()).searchParams) })
    if (path.startsWith('/api/v1/live/trades/') && path.endsWith('/prices'))
      return route.fulfill({ json: { tradeKey: 'gp-1', points: [] } })
    return route.fulfill({ status: 404, json: { detail: 'Not Found' } })
  })
  await page.goto('/')
  const push = (data: unknown) => {
    socket?.send(JSON.stringify({ ch: 'live:summary', seq: ++seq, type: 'delta', at: Date.now(), data }))
  }
  return { posts, push, sendTicks }
}

test('Reconnect now keeps one connection and never asks for the data again and again', async ({ page }) => {
  const connections: { open: boolean; sent: string[] }[] = []
  const stopped = { ...snapshot([gold(9820, [trade])]), feed: { status: 'stale', lastTickAt: null } }
  await signedIn(page, stopped, 200, undefined, (webSocket) => {
    const connection = { open: true, sent: [] as string[] }
    connections.push(connection)
    webSocket.onClose(() => {
      connection.open = false
      void webSocket.close() // the page hears of the close, as from a real server
    })
    return (operation) => {
      connection.sent.push(operation)
    }
  })
  for (let clicks = 1; clicks <= 2; clicks++) {
    await page.getByRole('button', { name: 'Reconnect now' }).click()
    await expect.poll(() => connections.length).toBe(clicks + 1)
  }
  await page.waitForTimeout(2_500) // longer than the first waits before a new try
  expect(connections.map((connection) => connection.open)).toEqual([false, false, true])
  expect(connections.flatMap((connection) => connection.sent)).not.toContain('resync')
})

test('live P&L follows the stream, and a trade closes after asking', async ({ page }) => {
  const { posts, push } = await signedIn(page, snapshot([gold(9820, [trade])]))

  const strip = page.getByRole('tablist', { name: 'Open trades by instrument' })
  await expect(strip.getByRole('tab', { name: 'Gold Petal, 1 trade, +₹60' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Pages' }).getByLabel('1 open trades')).toBeVisible()

  // a new price arrives over the WebSocket
  push(snapshot([gold(9850, [trade])]))
  await expect(strip.getByRole('tab', { name: 'Gold Petal, 1 trade, +₹150' })).toBeVisible()

  await strip.getByRole('tab', { name: /Gold Petal/ }).click()
  await page.getByRole('button', { name: 'Close Buy 3 g, HAB' }).click()
  const dialog = page.getByRole('dialog', { name: 'Close this trade?' })
  await expect(dialog).toContainText('+₹150')
  await dialog.getByRole('button', { name: 'Close trade' }).click()
  await expect.poll(() => posts.length).toBe(1)
  expect(posts[0]).toMatchObject({ url: '/api/v1/live/trades/gp-1/close', body: { qty: null } })
  expect(posts[0]?.key).toMatch(/^[0-9a-f-]{36}$/)

  // the engine closes it: the trade leaves, Closed today shows the exit
  const exit = {
    tradeKey: 'gp-1',
    strategyName: 'HAB',
    side: 'buy',
    qty: 3,
    closedAt: new Date().toISOString(),
    reason: 'manual',
    pnl: 150,
  }
  push(snapshot([gold(9850, [], [exit])]))
  await expect(page.getByRole('region', { name: 'Closed today' })).toContainText('Closed by you')
  await expect(page.getByRole('navigation', { name: 'Pages' }).getByLabel('1 open trades')).toBeHidden()
})

test('every tick shows at once, also without an open trade', async ({ page }) => {
  const { sendTicks } = await signedIn(page, snapshot([gold(9820, [])]))
  const tape = page.getByRole('region', { name: 'Live ticks' })
  await expect(tape).toContainText('No ticks yet')
  await expect(page.getByText('9,820', { exact: true })).toBeVisible()

  // 100 trades much faster than the page is drawn: none is left out
  const start = Date.now()
  for (let count = 0; count < 100; count++)
    sendTicks('delta', [
      {
        id: start + count,
        at: start + count,
        time: Math.floor((start + count) / 1000),
        price: 9821 + (count % 3),
        qty: 1,
        volume: 5000 + count,
        bid: 9820,
        ask: 9824,
      },
    ])
  await expect(tape.getByRole('listitem')).toHaveCount(100)
  await expect(tape.getByRole('listitem').first()).toContainText('9,821')
  await expect(tape).toContainText('Traded today 5099 g')
  await expect(page.locator('.live-price')).toHaveText('9,821')
})

test('the live chart: ticks move it, every time frame and the line work, Nifty has its own', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const { sendTicks } = await signedIn(page, snapshot([gold(9820, [])]))
  const chart = page.getByRole('region', { name: 'Gold Petal chart' })
  await expect(chart.getByRole('img', { name: 'Gold Petal, 5m candles' })).toBeVisible()
  const legend = chart.locator('.ohlc')
  await expect(legend).toContainText('O ')
  const tick = (id: number, price: number, over = {}) => {
    const now = Date.now() // the moment it is sent: a new candle can have begun since the last one
    return {
      id,
      at: now,
      time: Math.floor(now / 1000),
      price,
      qty: 1,
      volume: 1,
      bid: null,
      ask: null,
      ...over,
    }
  }
  sendTicks('delta', [tick(1, 9999)])
  await expect(legend).toContainText('C 9,999')

  for (const timeframe of [
    '1m',
    '2m',
    '3m',
    '10m',
    '15m',
    '30m',
    '1h',
    '2h',
    '3h',
    '4h',
    '1d',
    '1w',
    '1mo',
    '5m',
  ]) {
    await chart.getByRole('button', { name: timeframe, exact: true }).click()
    await expect(chart.locator('.plot')).toHaveAttribute('aria-busy', 'false')
  }
  await expect(page.locator('.live-fade')).toHaveCount(0) // the old picture is gone after the change
  await chart.getByRole('button', { name: 'Line', exact: true }).click()
  await expect(chart.getByRole('img', { name: 'Gold Petal, 5m line' })).toBeVisible()

  await page.getByRole('button', { name: 'Open a tab' }).click()
  await page.getByRole('menuitem', { name: /Nifty 50/ }).click()
  await expect(page.getByRole('img', { name: 'Nifty 50, 5m line' })).toBeVisible()
  await page.mouse.move(0, 0) // over the chart, the legend shows the candle under the mouse
  sendTicks('delta', [tick(2, 24150.5, { qty: 0, volume: null })], 'NSE-NIFTY50-INDEX')
  await expect(page.locator('.ohlc')).toContainText('C 24,150.50')
  await expect(page.getByRole('tab', { name: 'Nifty 50, 24,150.50' })).toBeVisible()
  expect(errors).toEqual([])
})

test('the kill switch needs STOP typed exactly', async ({ page }) => {
  const { posts } = await signedIn(page, snapshot([gold(9820, [trade])]))
  await page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('button', { name: /Kill switch/ })
    .click()
  const dialog = page.getByRole('dialog', { name: 'Stop everything?' })
  const ok = dialog.getByRole('button', { name: 'Stop everything' })
  await dialog.getByLabel('Type STOP to confirm').fill('stop')
  await expect(ok).toBeDisabled()
  await dialog.getByLabel('Type STOP to confirm').fill('STOP')
  await ok.click()
  await expect.poll(() => posts.map((post) => post.url)).toEqual(['/api/v1/live/kill-switch'])
  expect(posts[0]?.body).toEqual({ confirm: 'STOP' })
})

test('until the backend has the API, Live says so and every other page works', async ({ page }) => {
  await signedIn(page, null, 404)
  await expect(page.getByText('Live trades need a newer backend')).toBeVisible()
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Strategies' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Strategies' })).toBeVisible()
})

test('phone width: the rail becomes a bottom bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signedIn(page, snapshot([gold(9820, [trade])]))
  const rail = page.getByRole('navigation', { name: 'Pages' })
  const bar = await rail.boundingBox()
  expect(bar).toMatchObject({ x: 0, width: 390 })
  expect(bar?.y).toBeGreaterThan(700)
  // every page is one tap away, with nothing pushed off the side
  for (const name of [/^Live paper trade/, 'Strategies', 'Settings'])
    await expect(rail.getByRole('link', { name })).toBeInViewport({ ratio: 1 })
  await expect(rail.getByRole('button', { name: 'Kill switch' })).toBeInViewport({ ratio: 1 })
})

const coded = (status: number, code: string, message: string): Answer => ({
  status,
  json: { detail: { code, message } },
})
const toast = (page: Page) => page.locator('.live-toast')

async function openGold(page: Page) {
  await page
    .getByRole('tablist', { name: 'Open trades by instrument' })
    .getByRole('tab', { name: /^Gold Petal/ })
    .click()
}

test('saving a new stop sends PATCH once with a fresh key; Undo sends the old levels', async ({ page }) => {
  const { posts } = await signedIn(page, snapshot([gold(9820, [trade])]), 200, (method) =>
    method === 'PATCH' ? { status: 200, json: trade } : undefined,
  )
  await openGold(page)
  await page.getByRole('button', { name: 'Buy 3 g, HAB, +₹60' }).click()
  const panel = page.getByRole('complementary', { name: 'Trade details' })
  await panel.getByRole('textbox', { name: 'Stop', exact: true }).fill('9790')
  await expect(panel.getByText('Loses ₹30 if hit, was ₹150')).toBeVisible()
  await panel.getByRole('button', { name: 'Save' }).click()
  await expect(toast(page)).toContainText('Saved. The new levels are live.')
  expect(posts).toHaveLength(1)
  expect(posts[0]).toMatchObject({
    method: 'PATCH',
    url: '/api/v1/live/trades/gp-1/levels',
    body: { stop: 9790, target: 9900 },
  })
  await toast(page).getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => posts.length).toBe(2)
  expect(posts[1]?.body).toEqual({ stop: 9750, target: 9900 })
  expect(posts[1]?.key).not.toBe(posts[0]?.key)
})

test("a stop on the wrong side is refused here; if the price moved first, the server's reason is shown", async ({
  page,
}) => {
  const { posts } = await signedIn(page, snapshot([gold(9820, [trade])]), 200, (method) =>
    method === 'PATCH'
      ? coded(422, 'STOP_WRONG_SIDE', 'The stop must be below the live price 9,785 for a buy.')
      : undefined,
  )
  await openGold(page)
  await page.getByRole('button', { name: 'Buy 3 g, HAB, +₹60' }).click()
  const panel = page.getByRole('complementary', { name: 'Trade details' })
  await panel.getByRole('textbox', { name: 'Stop', exact: true }).fill('9830')
  await expect(panel.getByText(/^Must be below 9,820$/)).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Save' })).toBeDisabled()
  expect(posts).toHaveLength(0)

  await panel.getByRole('textbox', { name: 'Stop', exact: true }).fill('9790')
  await panel.getByRole('button', { name: 'Save' }).click()
  await expect(toast(page)).toContainText(
    'Saving the stop and target failed. The stop must be below the live price 9,785 for a buy.',
  )
})

test('closing part of a trade sends the quantity the dialog shows', async ({ page }) => {
  const { posts } = await signedIn(page, snapshot([gold(9820, [trade])]))
  await openGold(page)
  await page.getByRole('button', { name: 'More for Buy 3 g, HAB' }).click()
  await page.getByRole('menuitem', { name: 'Close part' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'More' }).click()
  await dialog.getByRole('button', { name: /^Close 2 g/ }).click()
  await expect(toast(page)).toContainText('Closing 2 g. 1 g stays open.')
  expect(posts.map((post) => [post.url, post.body])).toEqual([['/api/v1/live/trades/gp-1/close', { qty: 2 }]])
})

test('close all with "pause for today" sends one request and shows progress until the trades are gone', async ({
  page,
}) => {
  const rangeTrade = {
    ...trade,
    tradeKey: 'gp-2',
    strategyName: 'ORB',
    side: 'sell',
    qty: 2,
    entry: 9850,
    stop: 9900,
    target: 9700,
  }
  const { posts, push } = await signedIn(
    page,
    snapshot([gold(9820, [trade, rangeTrade])]),
    200,
    (_method, path) =>
      path.endsWith('/close-all') ? { status: 202, json: { accepted: ['gp-1', 'gp-2'] } } : undefined,
  )
  await openGold(page)
  await page.getByRole('button', { name: 'Close all 2 trades' }).click()
  const dialog = page.getByRole('dialog', { name: 'Close all 2 Gold Petal trades?' })
  await dialog.getByRole('checkbox', { name: /Also pause .* for today/ }).check()
  await dialog.getByRole('button', { name: 'Close 2 trades' }).click()
  await expect(page.getByRole('button', { name: 'Closing 0 of 2' })).toBeDisabled()
  expect(posts.map((post) => [post.url, post.body])).toEqual([
    ['/api/v1/live/instruments/MCX-GOLDPETAL/close-all', { pauseStrategies: true }],
  ])
  const now = new Date().toISOString()
  push(
    snapshot([
      gold(
        9820,
        [rangeTrade],
        [
          {
            tradeKey: 'gp-1',
            strategyName: 'HAB',
            side: 'buy',
            qty: 3,
            closedAt: now,
            reason: 'manual',
            pnl: 60,
          },
        ],
      ),
    ]),
  )
  await expect(page.getByRole('button', { name: 'Closing 1 of 2' })).toBeVisible()
  push(
    snapshot([
      gold(
        9820,
        [],
        [
          {
            tradeKey: 'gp-1',
            strategyName: 'HAB',
            side: 'buy',
            qty: 3,
            closedAt: now,
            reason: 'manual',
            pnl: 60,
          },
          {
            tradeKey: 'gp-2',
            strategyName: 'ORB',
            side: 'sell',
            qty: 2,
            closedAt: now,
            reason: 'manual',
            pnl: 60,
          },
        ],
      ),
    ]),
  )
  await expect(page.getByText('No open trades in Gold Petal')).toBeVisible()
})

test('a close the broker rejected keeps the trade, says why and offers Try again', async ({ page }) => {
  const { push } = await signedIn(page, snapshot([gold(9820, [trade])]))
  await openGold(page)
  await expect(page.getByRole('button', { name: 'Buy 3 g, HAB, +₹60' })).toBeVisible()
  push(
    snapshot([gold(9820, [{ ...trade, status: 'close_failed', statusMessage: 'The order was rejected.' }])]),
  )
  await expect(toast(page)).toContainText('Buy 3 g, HAB is still open. The order was rejected.')
  await toast(page).getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('dialog', { name: 'Close this trade?' })).toBeVisible()
})

test('two markets with alike names get a tab each, and closing all in one leaves the other alone', async ({
  page,
}) => {
  // the API can send several instruments; two whose names start alike
  const ounceGold = (instrumentId: string, name: string, tradeKey: string) => ({
    ...gold(3752.46, [{ ...trade, tradeKey, qty: 0.5, entry: 3750, stop: 3740, target: 3770 }]),
    instrumentId,
    name,
    description: 'XAU/USD spot, P&L in ₹',
    exchange: 'FX',
    unit: 'oz',
    priceDecimals: 2,
    tickSize: 0.01,
    pointValue: 90,
  })
  const { posts } = await signedIn(
    page,
    snapshot([
      ounceGold('FX-XAUUSD', 'XAU/USD', 'x-1'),
      ounceGold('FX-XAUUSD-RT', 'XAU/USD runtime', 'rt-1'),
    ]),
  )
  const strip = page.getByRole('tablist', { name: 'Open trades by instrument' })
  await expect(strip.getByRole('tab', { name: /^XAU\/USD, 1 trade,/ })).toBeVisible()
  await expect(strip.getByRole('tab', { name: /^XAU\/USD runtime, 1 trade,/ })).toBeVisible()
  await strip.getByRole('tab', { name: /^XAU\/USD runtime,/ }).click()
  await expect(strip.getByRole('tab', { name: /^XAU\/USD runtime,/ })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await page.getByRole('button', { name: 'Close trade' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Close 1 trade' }).click()
  await expect
    .poll(() => posts.map((post) => post.url))
    .toEqual(['/api/v1/live/instruments/FX-XAUUSD-RT/close-all'])
})

test("every error code of the Live API shows the backend's own message", async ({ page }) => {
  // codes and statuses of the backend's app/api/v1_live.py
  const errors: [number, string, string][] = [
    [400, 'IDEMPOTENCY_KEY_REQUIRED', 'The request needs an Idempotency-Key header (up to 128 characters).'],
    [404, 'TRADE_NOT_FOUND', 'This trade is no longer open.'],
    [404, 'INSTRUMENT_NOT_FOUND', 'There is no instrument MCX-GOLDPETAL on Live trades.'],
    [409, 'TRADE_CLOSING', 'This trade is already being closed.'],
    [409, 'NOT_ALLOWED', 'This trade can only be closed as a whole now.'],
    [422, 'BAD_QTY', 'Close between 1 and 2 g.'],
    [422, 'STOP_WRONG_SIDE', 'The stop must be below the live price 9,820 for a buy.'],
    [422, 'TARGET_WRONG_SIDE', 'The target must be above the live price 9,820 for a buy.'],
    [422, 'CONFIRM_REQUIRED', 'Type STOP to close every trade and pause every strategy.'],
    [
      503,
      'ENGINE_OFFLINE',
      'The trading engine is not running. Your trade is still open; try again when the engine is back.',
    ],
  ]
  let now = 0
  const { posts } = await signedIn(page, snapshot([gold(9820, [trade])]), 200, () => {
    // past the last code: accept, so a stray extra request is counted, not refused
    return now < errors.length ? coded(...errors[now]) : undefined
  })
  await openGold(page)
  for (const [, , message] of errors) {
    await page.getByRole('button', { name: 'Close Buy 3 g, HAB' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Close trade' }).click()
    await expect(toast(page)).toHaveText(
      new RegExp(`^Close failed\\. ${message.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
    )
    await expect(page.getByRole('dialog')).toHaveCount(0)
    now++
  }
  expect(posts).toHaveLength(errors.length)
})

test('a double click on a confirm button sends the action once', async ({ page }) => {
  const { posts } = await signedIn(page, snapshot([gold(9820, [trade])]), 200, () => ({
    status: 202,
    json: { accepted: ['gp-1'] },
    delay: 600,
  }))
  await openGold(page)
  await page.getByRole('button', { name: 'Close Buy 3 g, HAB' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Close trade' }).dblclick()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.waitForTimeout(800)
  expect(posts).toHaveLength(1)

  // the kill switch too
  await page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('button', { name: /Kill switch/ })
    .click()
  const kill = page.getByRole('dialog', { name: 'Stop everything?' })
  await kill.getByLabel('Type STOP to confirm').fill('STOP')
  await kill.getByRole('button', { name: 'Stop everything' }).dblclick()
  await expect(kill).toHaveCount(0)
  await page.waitForTimeout(800)
  expect(posts.map((post) => post.url)).toEqual([
    '/api/v1/live/trades/gp-1/close',
    '/api/v1/live/kill-switch',
  ])
})
