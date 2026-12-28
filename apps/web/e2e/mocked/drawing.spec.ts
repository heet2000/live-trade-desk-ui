import { expect, test, type Page, type WebSocketRoute } from '@playwright/test'

/** Drawing on the real chart, with the API answered here: needs only this frontend. */

const listed = (instrumentId: string, name: string, exchange: string) => ({
  ...{ instrumentId, name, description: exchange, exchange, priceDecimals: 0 },
  ...{ lastDay: '2026-12-24', last: 9820, prevClose: 9800 },
})
/** The first one of the menu. */
const EMOJI = '🎯'
const END = Date.parse('2026-12-24T10:00:00Z') / 1000
const candles = (timeframe: string) => {
  const step = timeframe === '1h' ? 3600 : 300
  const length = timeframe === '1h' ? 100 : 300
  const price = (index: number) => 9800 + Math.round(60 * Math.sin(index / 17) + 15 * Math.sin(index / 3))
  return {
    ...{ instrumentId: '', timeframe, more: false, sessionOpen: 570, current: true },
    candles: Array.from({ length }, (_, index) => {
      const [open, close] = [price(index), price(index + 1)]
      return [
        END - (length - 1 - index) * step,
        open,
        Math.max(open, close) + 5,
        Math.min(open, close) - 5,
        close,
        10,
      ]
    }),
  }
}

interface AccountDrawings {
  instrumentId: string
  version: number
  items: unknown[]
}

/** `account`: the drawings the backend keeps; without it the backend is an older one, which cannot. */
async function open(
  page: Page,
  socket: (route: WebSocketRoute) => void = () => undefined,
  account?: Map<string, AccountDrawings>,
) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.routeWebSocket(/\/api\/v1\/ws/, socket)
  await page.route(/\/api\//, (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/auth/me')
      return route.fulfill({ json: { id: 'user', email: 'demo@example.test', display_name: 'Demo' } })
    if (account && url.pathname === '/api/v1/drawings') return route.fulfill({ json: [...account.values()] })
    if (account && url.pathname.startsWith('/api/v1/drawings/')) {
      const instrumentId = url.pathname.split('/').at(-1) ?? ''
      const body = route.request().postDataJSON() as Omit<AccountDrawings, 'instrumentId'>
      if (body.version !== (account.get(instrumentId)?.version ?? 0))
        return route.fulfill({ status: 409, json: { detail: { code: 'DRAWINGS_CHANGED', message: '' } } })
      const saved = { instrumentId, version: body.version + 1, items: body.items }
      account.set(instrumentId, saved)
      return route.fulfill({ json: saved })
    }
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
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^Nifty 50/ })
      .click()
  } else await tab.click()
  await expect(page.getByRole('img', { name: /^Nifty 50/ })).toBeVisible()
  await expect(page.locator('.plot')).toHaveAttribute('aria-busy', 'false')
}
const box = async (page: Page) => {
  const bounds = await page.locator('.live-chart .canvas').boundingBox()
  if (!bounds) throw new Error('no chart')
  return bounds
}
/** Presses at the first place, goes over the others and lets go. */
const pull = async (page: Page, ...path: [number, number][]) => {
  const bounds = await box(page)
  for (const [index, [x, y]] of path.entries()) {
    await page.mouse.move(bounds.x + x, bounds.y + y, { steps: 4 })
    if (!index) await page.mouse.down()
  }
  await page.mouse.up()
}
const openTools = (page: Page) =>
  page
    .getByRole('toolbar', { name: 'Drawing tools' })
    .getByRole('button', { name: /^More tools/ })
    .click()
/** Everything behind "More tools": the other tools, the look of the chart and what is done to all drawings. */
const fromMenu = async (page: Page, name: string | RegExp) => {
  await openTools(page)
  const menu = page.getByRole('menu', { name: 'More tools' })
  await menu
    .getByRole('menuitemradio', { name, exact: true })
    .or(menu.getByRole('menuitem', { name, exact: true }))
    .click()
}
const ON_THE_BAR = ['Trend line', 'Horizontal line', 'Brush', 'Measure']
const tool = (page: Page, name: string) =>
  ON_THE_BAR.includes(name)
    ? page.getByRole('toolbar', { name: 'Drawing tools' }).getByRole('button', { name }).click()
    : fromMenu(page, name)
const chosen = (page: Page) => page.getByRole('toolbar', { name: 'Chosen drawing' })
/** The menu says how many there are; without a drawing there is nothing to remove. */
const count = async (page: Page, expected: number) => {
  await openTools(page)
  const remove = page.getByRole('menuitem', { name: /^Remove all drawings/ })
  if (expected) await expect(remove).toHaveText(`Remove all drawings (${String(expected)})`)
  else await expect(remove).toHaveCount(0)
  await page.keyboard.press('Escape')
}
/** Is the canvas painted in the theme's blue at this place (the colour of a new drawing)? */
const blueAt = async (page: Page, x: number, y: number) =>
  page.locator('.live-chart .canvas').evaluate(
    (element, [pointX, pointY]) => {
      const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      if (!context) throw new Error('no canvas')
      const probe = document.createElement('i')
      probe.style.color = 'var(--info)'
      element.append(probe)
      context.fillStyle = getComputedStyle(probe).color
      probe.remove()
      context.fillRect(0, 0, 1, 1)
      const want = context.getImageData(0, 0, 1, 1).data
      const box = element.getBoundingClientRect()
      for (const layer of element.querySelectorAll('canvas')) {
        const rect = layer.getBoundingClientRect()
        const [left, top] = [box.left + pointX - rect.left, box.top + pointY - rect.top]
        if (left < 0 || top < 0 || left >= rect.width || top >= rect.height) continue
        const ratio = layer.width / rect.width
        context.canvas.width = context.canvas.height = 9
        context.drawImage(layer, Math.round(left * ratio) - 4, Math.round(top * ratio) - 4, 9, 9, 0, 0, 9, 9)
        const pixels = context.getImageData(0, 0, 9, 9).data
        for (let index = 0; index < pixels.length; index += 4)
          if (
            [0, 1, 2].every(
              (channel) => Math.abs((pixels[index + channel] ?? 0) - (want[channel] ?? 0)) < 12,
            ) &&
            (pixels[index + 3] ?? 0) > 200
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
  await tool(page, 'Horizontal line')
  expect(await blueAt(page, 200, 150)).toBe(false)
  await pull(page, [300, 150])
  await count(page, 1)
  await expect.poll(() => blueAt(page, 200, 150)).toBe(true)

  await page.getByRole('tab', { name: /^Nifty 50/ }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Hide tab' }).click()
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
  await fromMenu(page, 'Line')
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
  for (const [index, name] of two.entries()) {
    await tool(page, name)
    await pull(page, [100 + 150 * index, 250], [200 + 150 * index, 120])
  }
  await tool(page, 'XABCD pattern')
  for (const corner of [
    [420, 300],
    [450, 150],
    [480, 240],
    [510, 180],
    [540, 320],
  ] as [number, number][])
    await pull(page, corner)
  await tool(page, 'Long position')
  await pull(page, [600, 200])
  await tool(page, 'Brush')
  await pull(page, [100, 320], [140, 340], [180, 310])
  await tool(page, 'Text')
  await pull(page, [220, 340])
  await page.keyboard.type('support')
  await page.keyboard.press('Enter')
  await fromMenu(page, EMOJI)
  await pull(page, [330, 340])
  await count(page, 7)
  await tool(page, 'Measure')
  await pull(page, [700, 300], [760, 250])
  await count(page, 7) // a measurement is not kept
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/draw.png` })
  await fromMenu(page, /^Remove all/)
  await count(page, 0)
  expect(errors).toEqual([])
})

/** The price in the middle of the chart, as the cross shows it: a horizontal line made and read back. */
const priceAt = async (page: Page, y: number) => {
  await page.evaluate(() => localStorage.removeItem('desk.live.drawings.MCX-GOLDPETAL'))
  await tool(page, 'Horizontal line')
  await pull(page, [300, y])
  return page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('desk.live.drawings.MCX-GOLDPETAL') ?? '[]') as {
      points: { price: number }[]
    }[]
    return all.at(-1)?.points[0]?.price ?? NaN
  })
}

test('a double click on the price scale fits the prices again', async ({ page }) => {
  await open(page)
  const span = async () => (await priceAt(page, 60)) - (await priceAt(page, 360))
  const fitted = await span()
  const bounds = await box(page)
  await pull(page, [bounds.width - 20, 150], [bounds.width - 20, 300]) // squeezes the prices
  const squeezed = await span()
  expect(squeezed).toBeGreaterThan(fitted * 1.3)
  await page.mouse.dblclick(bounds.x + bounds.width - 20, bounds.y + 200)
  await expect.poll(span).toBeCloseTo(fitted, -1)
  // a slow double click, as slow as the computer allows
  await pull(page, [bounds.width - 20, 150], [bounds.width - 20, 300])
  expect(await span()).toBeGreaterThan(fitted * 1.3)
  await page.mouse.move(bounds.x + bounds.width - 20, bounds.y + 200)
  await page.waitForTimeout(600) // apart from the pull
  await page.mouse.down()
  await page.mouse.up()
  await page.waitForTimeout(700)
  await page.mouse.down({ clickCount: 2 })
  await page.mouse.up({ clickCount: 2 })
  await expect.poll(span).toBeCloseTo(fitted, -1)
  // after zooming in
  await tool(page, 'Zoom in')
  await pull(page, [200, 100], [400, 250])
  expect(await span()).toBeLessThan(fitted * 0.8)
  await tool(page, 'Zoom out') // other candles than at first: about the same height
  await expect.poll(async () => Math.abs((await span()) / fitted - 1)).toBeLessThan(0.2)
})

/** The labels under the candles as a picture: equal pictures are the same times in the same places. */
const times = async (page: Page) => {
  const bounds = await box(page)
  await page.mouse.move(bounds.x + bounds.width - 20, bounds.y + 200) // no cross on the candles
  await page.waitForTimeout(400) // the old picture has faded out
  const clip = { x: bounds.x, y: bounds.y + bounds.height - 24, width: bounds.width - 80, height: 24 }
  return (await page.screenshot({ clip })).toString('base64')
}
/** The labels of the prices, without the times below them. */
const prices = async (page: Page) => {
  const bounds = await box(page)
  await page.mouse.move(5, 5)
  await page.waitForTimeout(400)
  const clip = { x: bounds.x + bounds.width - 50, y: bounds.y, width: 50, height: bounds.height - 30 }
  return (await page.screenshot({ clip })).toString('base64')
}
const wheel = async (page: Page, fromRight: number, deltaY: number) => {
  const bounds = await box(page)
  await page.mouse.move(bounds.x + bounds.width - fromRight, bounds.y + 200)
  for (let notch = 0; notch < 5; notch++) await page.mouse.wheel(0, deltaY)
}

test('the wheel on the prices zooms only the prices; Reset view brings both back', async ({ page }) => {
  const errors = await open(page)
  const span = async () => (await priceAt(page, 60)) - (await priceAt(page, 360))
  const [firstTimes, firstPrices, fitted] = [await times(page), await prices(page), await span()]

  await wheel(page, 20, -100)
  expect(await times(page)).toBe(firstTimes)
  expect(await prices(page)).not.toBe(firstPrices)
  const zoomed = await span()
  expect(Math.log(zoomed / fitted)).toBeCloseTo(-0.5, 1)
  for (let round = 0; round < 4; round++) await wheel(page, 20, 100) // past 10,000: a longer label
  expect(await times(page)).toBe(firstTimes)
  expect(await priceAt(page, 60)).toBeGreaterThan(10_000)
  expect(Math.log((await span()) / fitted)).toBeCloseTo(1.5, 1)

  // on the candles the wheel zooms the time, and the prices keep their zoom, also after a pull
  await wheel(page, 500, -100)
  expect(await times(page)).not.toBe(firstTimes)
  await pull(page, [500, 100], [620, 100])
  expect(Math.log((await span()) / fitted)).toBeCloseTo(1.5, 1)

  await fromMenu(page, 'Reset view')
  await expect.poll(() => times(page)).toBe(firstTimes)
  await expect.poll(span).toBeCloseTo(fitted, -1)
  expect(errors).toEqual([])
})

test('new ticks keep a zoom of the prices, and another time frame shows every candle', async ({ page }) => {
  let tick: (price: number) => void = () => undefined
  let seq = 0
  await open(page, (socket) => {
    const send = (type: 'snapshot' | 'delta', ticks: unknown[]) => {
      const data = { instrumentId: 'MCX-GOLDPETAL', ticks }
      socket.send(JSON.stringify({ ch: 'ticks:MCX-GOLDPETAL', seq: ++seq, type, at: Date.now(), data }))
    }
    socket.onMessage((raw) => {
      const message = JSON.parse(String(raw)) as { op: string; channels?: string[] }
      if (message.op === 'subscribe' && message.channels?.includes('ticks:MCX-GOLDPETAL'))
        send('snapshot', [])
    })
    tick = (price) => {
      const now = { id: seq, at: Date.now(), time: END + 60 + seq, price, qty: 1, volume: seq }
      send('delta', [{ ...now, bid: null, ask: null }])
    }
  })
  const span = async () => (await priceAt(page, 60)) - (await priceAt(page, 360))
  const fitted = await span()
  await wheel(page, 20, -100)
  const [top, zoomed] = [await priceAt(page, 60), await span()]
  await page.mouse.move(5, 5) // the legend shows the newest candle again
  for (const price of [9700, 9990, 9850]) tick(price)
  await expect(page.locator('.price-readout')).toContainText('C 9,850')
  await expect(page.locator('.price-readout')).toContainText('H 9,990')
  expect(await priceAt(page, 60)).toBe(top)
  expect(await span()).toBe(zoomed)
  await page.getByRole('button', { name: '1h', exact: true }).click()
  await expect(page.locator('.plot')).toHaveAttribute('aria-busy', 'false')
  await expect.poll(span).toBeGreaterThan(fitted * 0.8) // about the same prices as at first
})

test('Zoom out goes back to exactly the same times and prices', async ({ page }) => {
  await open(page)
  await pull(page, [400, 100], [560, 100]) // some candles back
  await wheel(page, 20, 100) // and prices set by hand
  const [firstTimes, firstPrices] = [await times(page), await prices(page)]
  await tool(page, 'Zoom in')
  await pull(page, [200, 100], [400, 250])
  expect(await times(page)).not.toBe(firstTimes)
  await tool(page, 'Zoom out')
  expect(await times(page)).toBe(firstTimes)
  expect(await prices(page)).toBe(firstPrices)
})

test('what is drawn in one browser is on the chart in another one of the same account', async ({
  browser,
}) => {
  const account = new Map<string, AccountDrawings>()
  const [desk, laptop] = [await browser.newContext(), await browser.newContext()]
  const [first, second] = [await desk.newPage(), await laptop.newPage()]
  await open(first, undefined, account)
  await tool(first, 'Trend line')
  await pull(first, [200, 100], [400, 200])
  await count(first, 1)
  await expect.poll(() => account.get('MCX-GOLDPETAL')?.items.length).toBe(1)

  await open(second, undefined, account)
  await count(second, 1)
  await fromMenu(second, 'Remove all drawings (1)')
  await expect.poll(() => account.get('MCX-GOLDPETAL')?.items.length).toBe(0)
  await first.reload()
  await count(first, 0)
  await Promise.all([desk.close(), laptop.close()])
})

test('phone width: the drawings are there to look at, without the tools', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const line = {
    ...{ id: 'line', tool: 'level', colour: 'info' },
    points: [{ time: END, price: 9800 }],
  }
  const account = new Map<string, AccountDrawings>([
    ['MCX-GOLDPETAL', { instrumentId: 'MCX-GOLDPETAL', version: 1, items: [line] }],
  ])
  await open(page, undefined, account)
  await expect(page.getByRole('toolbar', { name: 'Drawing tools' })).toHaveCount(0)
  const { height } = await box(page)
  await expect
    .poll(async () => {
      for (let y = 20; y < height - 30; y += 4) if (await blueAt(page, 100, y)) return true
      return false
    })
    .toBe(true)
  // the look of the chart is behind the time frames
  await page.getByRole('group', { name: 'Time frame' }).getByRole('button', { name: 'More' }).click()
  await page.getByRole('menuitemradio', { name: 'Line', exact: true }).click()
  await expect(page.getByRole('img', { name: 'Gold Petal, 5m line' })).toBeVisible()
})
