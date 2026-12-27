import { expect, test } from '@playwright/test'

/** Read-only, against the real backend: this test never closes a trade, changes a level or presses a button that
 * acts on the paper account. It passes with or without open trades. */
test('Live loads from the real API, subscribes to live:summary and shows every instrument', async ({
  page,
}) => {
  const sent: string[] = []
  page.on('websocket', (socket) => {
    socket.on('framesent', (frame) => {
      if (typeof frame.payload === 'string') sent.push(frame.payload)
    })
  })

  await page.goto('/login')
  await page.getByRole('button', { name: 'Open demo workspace' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('tablist', { name: 'Open trades by instrument' })).toBeVisible()
  await expect(page.getByText(/not available yet|has no Live Trades API/)).toHaveCount(0)

  await expect
    .poll(() =>
      sent.some((message) => {
        const parsed = JSON.parse(message) as { op?: string; channels?: string[] }
        return parsed.op === 'subscribe' && (parsed.channels ?? []).includes('live:summary')
      }),
    )
    .toBe(true)

  const response = await page.request.get('/api/v1/live')
  expect(response.ok()).toBe(true)
  const snapshot = (await response.json()) as {
    strategiesRunning: number
    instruments: { instrumentId: string; name: string; trades: unknown[] }[]
  }
  const withTrades = snapshot.instruments.filter((instrument) => instrument.trades.length > 0)
  const idle = snapshot.instruments.filter((instrument) => !instrument.trades.length)

  const strip = page.getByRole('tablist', { name: 'Open trades by instrument' })
  for (const instrument of withTrades) {
    await expect(
      strip.getByRole('tab', {
        name: new RegExp(`^${escape(instrument.name)}, ${String(instrument.trades.length)} trades?,`),
      }),
    ).toBeVisible()
  }
  if (!withTrades.length) {
    await expect(page.getByText('No open trades', { exact: true })).toBeVisible()
    const running =
      snapshot.strategiesRunning > 0
        ? `${String(snapshot.strategiesRunning)} ${snapshot.strategiesRunning === 1 ? 'strategy is' : 'strategies are'} running`
        : 'No strategy is paper trading right now.'
    await expect(page.getByText(running, { exact: false })).toBeVisible()
  }

  // a market without trades can be opened from "+", by name
  await strip.getByRole('button', { name: 'Open a tab' }).click()
  const menu = page.getByRole('menu', { name: 'Open a tab' })
  for (const instrument of idle)
    await expect(
      menu.getByRole('menuitem', { name: new RegExp(escape(instrument.name)) }).first(),
    ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
})

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
