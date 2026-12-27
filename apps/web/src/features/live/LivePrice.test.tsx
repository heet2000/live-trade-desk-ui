import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { ticksChannel, useDesk, type LiveSnapshot, type LiveTick } from '@desk/live-stream'
import { instrument, snapshot, tick } from '../../test/liveData'
import { mockApi, renderPage } from '../../test/utils'
import { LivePage } from './LivePage'
import { atTicks, tickTime } from './model'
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
