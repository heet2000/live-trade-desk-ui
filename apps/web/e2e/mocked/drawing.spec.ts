import { expect, test, type Page } from '@playwright/test'

/** Drawing on the real chart, with the API answered here: needs only this frontend. */

const listed = (instrumentId: string, name: string, exchange: string) => ({
  ...{ instrumentId, name, description: exchange, exchange, priceDecimals: 0 },
  ...{ lastDay: '2026-12-24', last: 9820, prevClose: 9800 },
})
const END = Date.parse('2026-12-24T10:00:00Z') / 1000
const candles = (tf: string) => {
  const step = tf === '1h' ? 3600 : 300
  const n = tf === '1h' ? 100 : 300
  const price = (i: number) => 9800 + Math.round(60 * Math.sin(i / 17) + 15 * Math.sin(i / 3))
  return {
    ...{ instrumentId: '', timeframe: tf, more: false, sessionOpen: 570, current: true },
    candles: Array.from({ length: n }, (_, i) => {
      const [o, c] = [price(i), price(i + 1)]
      return [END - (n - 1 - i) * step, o, Math.max(o, c) + 5, Math.min(o, c) - 5, c, 10]
    }),
  }
}

async function open(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.routeWebSocket(/\/api\/v1\/ws/, () => undefined)
  await page.route(/\/api\//, (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/auth/me')
      return route.fulfill({ json: { id: 1, email: 'demo@example.test', display_name: 'Demo' } })
    if (url.pathname === '/api/v1/charts')
      return route.fulfill({
        json: [listed('MCX-GOLDPETAL', 'Gold Petal', 'MCX'), listed('NSE-NIFTY50-INDEX', 'Nifty 50', 'NSE')],
      })
    if (url.pathname.startsWith('/api/v1/charts/'))
      return route.fulfill({ json: candles(url.searchParams.get('timeframe') ?? '') })
    if (url.pathname === '/api/v1/live')
      return route.fulfill({
        json: {
          ...{ mode: 'paper', currency: 'INR', instruments: [], openPnl: 0, bookedToday: 0, openTrades: 0 },
          ...{ feed: { status: 'closed', lastPriceAt: null }, entriesPaused: false, closedToday: [] },
        },
      })
    return route.fulfill({ status: 404, json: { detail: 'Not Found' } })
  })
  await page.goto('/')
  await expect(page.getByRole('img', { name: 'Gold Petal, 5m candles' })).toBeVisible()
  await expect(page.locator('.plot')).toHaveAttribute('aria-busy', 'false')
  return errors
}

const openNifty = async (page: Page) => {
  const tab = page.getByRole('tab', { name: /^Nifty 50/ })
  if (!(await tab.count())) {
    await page.getByRole('button', { name: 'Open a tab' }).click()
    await page.getByRole('menuitem', { name: /Nifty 50/ }).click()
  } else await tab.click()
  await expect(page.getByRole('img', { name: /^Nifty 50/ })).toBeVisible()
  await expect(page.locator('.plot')).toHaveAttribute('aria-busy', 'false')
}
const box = async (page: Page) => {
  const b = await page.locator('.lv-chart .canvas').boundingBox()
  if (!b) throw new Error('no chart')
  return b
}
/** Presses at the first place, goes over the others and lets go. */
const pull = async (page: Page, ...at: [number, number][]) => {
  const b = await box(page)
  for (const [i, [x, y]] of at.entries()) {
    await page.mouse.move(b.x + x, b.y + y, { steps: 4 })
    if (!i) await page.mouse.down()
  }
  await page.mouse.up()
}
const tool = (page: Page, name: string | RegExp) =>
  page.getByRole('toolbar', { name: 'Drawing tools' }).getByRole('button', { name }).click()
const chosen = (page: Page) => page.getByRole('toolbar', { name: 'Chosen drawing' })
const count = (page: Page, n: number) =>
  expect(page.getByRole('button', { name: `Remove all drawings (${n})` })).toBeVisible()
/** Is the canvas painted in the theme's blue at this place (the colour of a new drawing)? */
const blueAt = async (page: Page, x: number, y: number) =>
  page.locator('.lv-chart .canvas').evaluate(
    (el, [px, py]) => {
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      if (!c) throw new Error('no canvas')
      const probe = document.createElement('i')
      probe.style.color = 'var(--info)'
      el.append(probe)
      c.fillStyle = getComputedStyle(probe).color
      probe.remove()
      c.fillRect(0, 0, 1, 1)
      const want = c.getImageData(0, 0, 1, 1).data
      const box = el.getBoundingClientRect()
      for (const layer of el.querySelectorAll('canvas')) {
        const r = layer.getBoundingClientRect()
        const [left, top] = [box.left + px - r.left, box.top + py - r.top]
        if (left < 0 || top < 0 || left >= r.width || top >= r.height) continue
        const k = layer.width / r.width
        c.canvas.width = c.canvas.height = 9
        c.drawImage(layer, Math.round(left * k) - 4, Math.round(top * k) - 4, 9, 9, 0, 0, 9, 9)
        const d = c.getImageData(0, 0, 9, 9).data
        for (let i = 0; i < d.length; i += 4)
          if (
            [0, 1, 2].every((j) => Math.abs((d[i + j] ?? 0) - (want[j] ?? 0)) < 12) &&
            (d[i + 3] ?? 0) > 200
          )
            return true
      }
      return false
    },
    [x, y] as const,
  )

test('levels marked on Nifty are there after closing its tab and after a reload', async ({ page }) => {
  const errors = await open(page)
  await openNifty(page)
  await tool(page, 'More lines')
  await page.getByRole('menuitemradio', { name: 'Horizontal line' }).click()
  expect(await blueAt(page, 200, 150)).toBe(false)
  await pull(page, [300, 150])
  await count(page, 1)
  await expect.poll(() => blueAt(page, 200, 150)).toBe(true)

  await page.getByRole('button', { name: 'Hide Nifty 50 tab' }).click()
  await expect(page.getByRole('tab', { name: /^Nifty 50/ })).toHaveCount(0)
  await expect(page.getByRole('img', { name: /^Gold Petal/ })).toBeVisible()
  await count(page, 0)
  await openNifty(page)
  await count(page, 1)
  await expect.poll(() => blueAt(page, 200, 150)).toBe(true)

  await page.reload()
  await expect(page.getByRole('tab', { name: /^Nifty 50/ })).toBeVisible()
  await openNifty(page)
  await count(page, 1)
  await expect.poll(() => blueAt(page, 200, 150)).toBe(true)
  // the same price on another time frame and on the line chart
  await page.getByRole('button', { name: '1h', exact: true }).click()
  await expect(page.locator('.plot')).toHaveAttribute('aria-busy', 'false')
  await page.getByRole('button', { name: 'Line', exact: true }).click()
  await count(page, 1)
  expect(errors).toEqual([])
})

test('a line is drawn, moved without moving the chart, and removed; Undo brings it back', async ({
  page,
}) => {
  const errors = await open(page)
  await tool(page, 'Trend line')
  await pull(page, [200, 200], [400, 120])
  await expect(chosen(page)).toBeVisible()
  await expect.poll(() => blueAt(page, 300, 160)).toBe(true)
  await pull(page, [300, 160], [300, 260])
  await expect.poll(() => blueAt(page, 300, 260)).toBe(true)
  expect(await blueAt(page, 300, 160)).toBe(false)
  // beside the line the chart moves, and the line goes with it
  await pull(page, [500, 100], [600, 100])
  await expect(chosen(page)).toBeHidden()
  // (the prices fit again after the move, so the line can be a little higher or lower)
  let y = NaN
  await expect
    .poll(async () => {
      for (y = 160; y < 400; y += 4) if (await blueAt(page, 400, y)) return true
      return false
    })
    .toBe(true)
  await pull(page, [400, y])
  await page.keyboard.press('Delete')
  await count(page, 0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await count(page, 1)
  expect(errors).toEqual([])
})

test('every tool draws on the real chart', async ({ page }) => {
  const errors = await open(page)
  const two = ['Fib retracement', 'Range summary']
  for (const [i, name] of two.entries()) {
    await tool(page, name)
    await pull(page, [100 + 150 * i, 250], [200 + 150 * i, 120])
  }
  await tool(page, 'XABCD pattern')
  for (const at of [
    [420, 300],
    [450, 150],
    [480, 240],
    [510, 180],
    [540, 320],
  ] as [number, number][])
    await pull(page, at)
  await tool(page, 'Long position')
  await pull(page, [600, 200])
  await tool(page, 'Brush')
  await pull(page, [100, 320], [140, 340], [180, 310])
  await tool(page, 'Text')
  await pull(page, [220, 340])
  await page.keyboard.type('support')
  await page.keyboard.press('Enter')
  await tool(page, /^Emoji/)
  await pull(page, [330, 340])
  await count(page, 7)
  await tool(page, 'Measure')
  await pull(page, [700, 300], [760, 250])
  await count(page, 7) // a measurement is not kept
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/draw.png` })
  await tool(page, /^Remove all/)
  await count(page, 0)
  expect(errors).toEqual([])
})

/** The price in the middle of the chart, as the cross shows it: a horizontal line made and read back. */
const priceAt = async (page: Page, y: number) => {
  await page.evaluate(() => localStorage.removeItem('desk.live.drawings.MCX-GOLDPETAL'))
  await tool(page, 'More lines')
  await page.getByRole('menuitemradio', { name: 'Horizontal line' }).click()
  await pull(page, [300, y])
  return page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('desk.live.drawings.MCX-GOLDPETAL') ?? '[]') as {
      points: { p: number }[]
    }[]
    return all.at(-1)?.points[0]?.p ?? NaN
  })
}

test('a double click on the price scale fits the prices again', async ({ page }) => {
  await open(page)
  const span = async () => (await priceAt(page, 60)) - (await priceAt(page, 360))
  const fitted = await span()
  const b = await box(page)
  await pull(page, [b.width - 20, 150], [b.width - 20, 300]) // squeezes the prices
  const squeezed = await span()
  expect(squeezed).toBeGreaterThan(fitted * 1.3)
  await page.mouse.dblclick(b.x + b.width - 20, b.y + 200)
  await expect.poll(span).toBeCloseTo(fitted, -1)
  // the same after moving the chart up and down, and after zooming in
  await tool(page, 'Zoom in')
  await pull(page, [200, 100], [400, 250])
  await expect(page.getByRole('button', { name: 'Zoom out' })).toBeVisible()
  expect(await span()).toBeLessThan(fitted * 0.8)
  await tool(page, 'Zoom out') // other candles than at first: about the same height
  await expect.poll(async () => Math.abs((await span()) / fitted - 1)).toBeLessThan(0.2)
})

test('phone width: the tools are a row above the chart, and a finger draws', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const page = await context.newPage()
  await open(page)
  const b = await box(page)
  await tool(page, 'Trend line')
  await page.touchscreen.tap(b.x + 100, b.y + 150)
  await page.touchscreen.tap(b.x + 220, b.y + 100)
  await count(page, 1)
  const bar = await page.getByRole('toolbar', { name: 'Drawing tools' }).boundingBox()
  expect((bar?.y ?? 999) + (bar?.height ?? 0)).toBeLessThanOrEqual(b.y + 1)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/draw-p.png` })
  await context.close()
})
