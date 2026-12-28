import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { ticksChannel, useDesk, type LiveDepth, type LiveSnapshot, type LiveTick } from '@desk/live-stream'
import { depth, instrument, snapshot, tick } from '../../test/liveData'
import { mockApi, renderPage } from '../../test/mockPage'
import { LivePage } from './LivePage'
import { atTicks, tickTime } from './tradeNumbers'
import { EMPTY_TABS, useTabs } from './tabs'

const quiet = snapshot([instrument({ trades: [] })])

const send = (...ticks: LiveTick[]) => {
  act(() => {
    useDesk
      .getState()
      .applyFrames([
        { ch: ticksChannel('MCX-GOLDPETAL'), type: 'delta', data: { instrumentId: 'MCX-GOLDPETAL', ticks } },
      ])
  })
}
const sendDepth = (newest: LiveDepth, ...ticks: LiveTick[]) => {
  act(() => {
    useDesk.getState().applyFrames([
      {
        ch: ticksChannel('MCX-GOLDPETAL'),
        type: 'delta',
        data: { instrumentId: 'MCX-GOLDPETAL', ticks, depth: newest },
      },
    ])
  })
}
const rows = () =>
  within(screen.getByRole('list', { name: /Trades on the exchange/ })).getAllByRole('listitem')

async function open(snapshot: LiveSnapshot) {
  mockApi({ 'GET /api/v1/live': snapshot })
  renderPage(<LivePage />)
  return screen.findByRole('region', { name: 'Live ticks' })
}

beforeEach(() => {
  localStorage.clear()
  useDesk.getState().reset()
  useTabs.setState({ ...EMPTY_TABS })
})

describe('live ticks', () => {
  it('shows the gold price without an open trade, and moves it with each tick', async () => {
    const tape = await open(quiet)
    const price = () => screen.getByText('Gold Petal Jan, MCX').parentElement
    expect(price()).toHaveTextContent('9,820+15 today')
    expect(tape).toHaveTextContent('No ticks yet')

    send(tick(1, 9823))
    expect(price()).toHaveTextContent('9,823+18 today')
    expect(screen.getByText('9,823', { selector: '.live-price' })).toHaveClass('rise-odd')
    send(tick(2, 9822))
    expect(screen.getByText('9,822', { selector: '.live-price' })).toHaveClass('fall-even')
  })

  it('lists every trade, newest first, also at the same price', async () => {
    const tape = await open(quiet)
    send(tick(1, 9823), tick(2, 9823, { qty: 4 }), tick(3, 9821))
    send(tick(4, 9821, { qty: 0, bid: 9819, ask: null }))
    expect(rows().map((row) => [...row.children].slice(1).map((child) => child.textContent))).toEqual([
      ['9,821', '−2', '1 g'],
      ['9,823', '0', '4 g'],
      ['9,823', '0', '1 g'],
    ])
    expect(tape).toHaveTextContent('Bid 9,819 Ask –')
    expect(tape).toHaveTextContent('Traded today 5000 g')
  })

  it('says when the last tick came once they stop', async () => {
    const tape = await open(quiet)
    const now = Date.now()
    send(tick(1, 9823, { id: now, at: now }))
    expect(within(tape).getByText('Live')).toBeInTheDocument()
    send(tick(1, 9824, { id: now + 1, at: now - 60_000 }))
    expect(within(tape).getByText(/^Last tick /)).toBeInTheDocument()
  })

  it('is not live when the broker sends the last price again after the close', async () => {
    const tape = await open(quiet)
    const now = Date.now()
    const lastValue = Math.floor(now / 1000) - 60
    send(tick(1, 9823, { id: now, at: now }))
    expect(rows()).toHaveLength(1)
    send(tick(2, 9824, { id: now + 1, at: now, time: lastValue, volume: null, qty: 0, marketOpen: false }))
    expect(within(tape).queryByText('Live')).toBeNull()
    expect(within(tape).getByText(/^Market closed, last price /)).toBeInTheDocument()
    expect(rows()).toHaveLength(1) // not one more row
    expect(screen.getByText('9,824', { selector: '.live-price' })).toBeInTheDocument()
  })

  it('the open P&L moves with the tick, before the next snapshot', async () => {
    await open(snapshot())
    expect(screen.getByTestId('head-total')).toHaveTextContent('+₹60')
    send(tick(1, 9830))
    expect(screen.getByTestId('head-total')).toHaveTextContent('+₹90')
    await userEvent.click(screen.getByRole('tab', { name: /Gold Petal/ }))
    expect(screen.getByRole('button', { name: 'Buy 3 g, HAB, +₹90' })).toBeInTheDocument()
    expect(rows()).toHaveLength(1)
    send(tick(2, 9810))
    expect(screen.getByRole('button', { name: 'Buy 3 g, HAB, +₹30' })).toBeInTheDocument()
    expect(screen.getByText('+₹30', { selector: '.live-profit' }).className).toMatch(/fall-(even|odd)/)
  })
})

describe('the best bids and asks beside the ticks', () => {
  const depthRows = () =>
    within(screen.getByRole('table', { name: /bids and asks/ }))
      .getAllByRole('row')
      .slice(1)
      .map((row) => [...row.children].map((cell) => cell.textContent))

  it('shows the best 5, and each change at once, also without a trade', async () => {
    await open(quiet)
    expect(screen.getByRole('region', { name: 'Bids and asks' })).toHaveTextContent('No bids and asks yet')
    sendDepth(depth(12396))
    expect(screen.getByRole('table', { name: 'Best 5 bids and asks' })).toBeInTheDocument()
    expect(depthRows()).toHaveLength(5)
    expect(depthRows()[0]).toEqual(['1', '10', '12,396', '12,399', '10', '1'])
    expect(depthRows()[4]).toEqual(['5', '14', '12,392', '12,403', '14', '5'])
    sendDepth(depth(12397))
    expect(depthRows()[0]?.[2]).toBe('12,397')
    send(tick(1, 9823)) // a tick alone leaves them as they are
    expect(depthRows()[0]?.[2]).toBe('12,397')
  })

  it('shows 5 at most, and a dash where one side is shorter', async () => {
    await open(quiet)
    sendDepth(depth(12396, {}, 20))
    expect(depthRows()).toHaveLength(5)
    sendDepth(depth(12396, { asks: [{ price: 12399, qty: 1500, orders: null }] }))
    expect(depthRows()[0]?.slice(3)).toEqual(['12,399', '1,500', '–'])
    expect(depthRows()[1]?.slice(3)).toEqual(['–', '–', '–'])
  })

  it('is the same for every instrument, with its own decimals', async () => {
    const crude = instrument({
      instrumentId: 'MCX-CRUDEOIL',
      name: 'Crude Oil',
      unit: 'bbl',
      priceDecimals: 2,
      trades: [],
    })
    await open(snapshot([crude]))
    sendDepth(depth(12396)) // of Gold Petal: not on this page
    expect(screen.getByRole('region', { name: 'Bids and asks' })).toHaveTextContent('No bids and asks yet')
    act(() => {
      useDesk.getState().applyFrames([
        {
          ch: ticksChannel('MCX-CRUDEOIL'),
          type: 'delta',
          data: { instrumentId: 'MCX-CRUDEOIL', ticks: [], depth: depth(5100.5) },
        },
      ])
    })
    expect(depthRows()[0]).toEqual(['1', '10', '5,100.50', '5,103.50', '10', '1'])
  })

  it('says when they last changed, and that an index has none', async () => {
    await open(quiet)
    sendDepth(depth(12396, { at: Date.now() - 60_000 }))
    expect(screen.getByRole('table', { name: /last change/ })).toBeInTheDocument()
    sendDepth(depth(1, { bids: [], asks: [] }), tick(1, 25000, { volume: null, bid: null, ask: null }))
    expect(screen.getByText('An index has no bids and asks.')).toBeInTheDocument()
  })
})

describe('atTicks', () => {
  it('never puts an older tick over a newer price', () => {
    const live = snapshot()
    const gold = (id: number) => ({ 'MCX-GOLDPETAL': { last: tick(id, 9700) } })
    expect(atTicks(live, gold(-1))).toBe(live)
    // no price time (just after a start): the snapshot's own time decides
    const started = snapshot([instrument({ lastPriceAt: null })])
    expect(atTicks(started, gold(-1))).toBe(started)
    expect(atTicks(started, gold(1)).instruments[0]?.last).toBe(9700)
    expect(atTicks(live, { OTHER: { last: tick(1, 9700) } })).toBe(live)
    expect(atTicks(live, {})).toBe(live)
  })
})

describe('tickTime', () => {
  it('has milliseconds, and the day when it is not today', () => {
    const now = new Date('2026-12-24T12:00:00Z')
    expect(tickTime(Date.parse('2026-12-24T05:00:01.007Z'), 'Asia/Kolkata', now)).toBe('10:30:01.007')
    expect(tickTime(Date.parse('2026-12-23T05:00:01.120Z'), 'Asia/Kolkata', now)).toBe('23 Dec, 10:30:01.120')
  })
})
