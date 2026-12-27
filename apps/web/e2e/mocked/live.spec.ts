import { expect, test, type Page, type WebSocketRoute } from '@playwright/test'

/**
 * Live trades with the API answered here (page.route and page.routeWebSocket): needs only this frontend
 * (make dev or make up), not the backend. Shapes from docs/api/backend-contract.md, sections 3 and 4.
 */

const trade = {
  tradeKey: 'gp-1',
  engine: 'gold-petal',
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

async function signedIn(page: Page, live: unknown, status = 200) {
  const posts: { url: string; body: unknown; key: string | null }[] = []
  let socket: WebSocketRoute | null = null
  let seq = 0
  await page.routeWebSocket(/\/api\/v1\/ws/, (ws) => {
    socket = ws
    ws.onMessage((m) => {
      const msg = JSON.parse(String(m)) as { op: string; channels?: string[] }
      if (msg.op === 'subscribe' && msg.channels?.includes('live:summary') && status === 200)
        ws.send(
          JSON.stringify({ ch: 'live:summary', seq: ++seq, type: 'snapshot', at: Date.now(), data: live }),
        )
    })
  })
  await page.route(/\/api\//, async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path === '/api/auth/me')
      return route.fulfill({ json: { id: 1, email: 'demo@example.test', display_name: 'Demo' } })
    if (path === '/api/v1/live')
      return route.fulfill({ status, json: status === 200 ? live : { detail: 'Not Found' } })
    if (req.method() === 'POST' && path.startsWith('/api/v1/live/')) {
      posts.push({ url: path, body: req.postDataJSON(), key: await req.headerValue('Idempotency-Key') })
      return route.fulfill({ status: 202, json: { accepted: ['gp-1'] } })
    }
    return route.fulfill({ status: 404, json: { detail: 'Not Found' } })
  })
  await page.goto('/')
  const push = (data: unknown) => {
    socket?.send(JSON.stringify({ ch: 'live:summary', seq: ++seq, type: 'delta', at: Date.now(), data }))
  }
  return { posts, push }
}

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
  await expect.poll(() => posts.map((p) => p.url)).toEqual(['/api/v1/live/kill-switch'])
  expect(posts[0]?.body).toEqual({ confirm: 'STOP' })
})

test('until the backend has the API, Live says so and every other page works', async ({ page }) => {
  await signedIn(page, null, 404)
  await expect(page.getByText('Live Trades is not available yet')).toBeVisible()
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Strategies' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Strategies' })).toBeVisible()
})

test('phone width: the rail becomes a bottom bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signedIn(page, snapshot([gold(9820, [trade])]))
  const rail = page.getByRole('navigation', { name: 'Pages' })
  await expect(rail.getByRole('link', { name: /^Live paper trade/ })).toBeVisible()
  await expect(rail.getByRole('link', { name: 'Settings' })).toBeHidden()
})
