import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { ticksChannel, useDesk, type LiveDepth, type LiveSnapshot, type LiveTick } from '@desk/live-stream'
import { depth, instrument, snapshot, tick, trade } from '../../test/liveData'
import { mockApi, renderPage } from '../../test/mockPage'
import { onScreen } from '../../test/screenSize'
import { PLAN_B } from '../../test/strategyData'
import { LivePage } from './LivePage'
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

async function open(live: LiveSnapshot, more: Record<string, unknown> = {}) {
  mockApi({ 'GET /api/v1/live': live, ...more })
  renderPage(<LivePage />)
  await screen.findByRole('tablist')
}
/** The value under a name of the summary. */
const fact = (name: string) => screen.getByText(name, { selector: 'dt' }).nextElementSibling

beforeEach(() => {
  localStorage.clear()
  useDesk.getState().reset()
  useTabs.setState({ ...EMPTY_TABS })
})

describe('the numbers on top', () => {
  it('show the price without an open trade, and move it with each tick', async () => {
    await open(quiet)
    expect(fact('Open P&L, no trades')).toHaveTextContent('₹0')
    expect(fact('Gold Petal Jan, MCX')).toHaveTextContent('9,820 ▲ 15')
    send(tick(1, 9800))
    expect(fact('Gold Petal Jan, MCX')).toHaveTextContent('9,800 ▼ 5')
  })

  it('the open P&L moves with the tick, before the next snapshot, also in the list of trades', async () => {
    await open(snapshot())
    expect(screen.getByTestId('summary-total')).toHaveTextContent('+₹60')
    send(tick(1, 9830))
    expect(screen.getByTestId('summary-total')).toHaveTextContent('+₹90')
    expect(screen.getByRole('button', { name: 'Buy 3 g, HAB, +₹90' })).toBeInTheDocument()
    send(tick(2, 9810))
    expect(screen.getByRole('button', { name: 'Buy 3 g, HAB, +₹30' })).toBeInTheDocument()
  })

  it('show the account and the daily loss limit, or that it is off', async () => {
    const risk = (dailyLossPercent: number | null) => ({
      ...{ dailyLossPercent, maxDrawdownPercent: null, maxOpenTrades: null, trendRiskPercent: null },
      account: {
        ...{ value: 101834, lostToday: 0, lostTodayPercent: 0, drawdown: 0, drawdownPercent: 0 },
        ...{ openTrades: 1, heldBack: null, engineRunning: true },
      },
    })
    await open(snapshot(), { 'GET /api/v1/risk': risk(null) })
    await waitFor(() => {
      expect(fact('Account')).toHaveTextContent('₹1,01,834')
    })
    expect(fact('Daily loss limit')).toHaveTextContent('Off')
  })
})

describe('market closed', () => {
  it('says so when the broker sends the last price again after the close', async () => {
    await open(quiet)
    const now = Date.now()
    send(tick(1, 9823, { id: now, at: now }))
    expect(screen.queryByText('Market closed.')).toBeNull()
    const lastValue = Math.floor(now / 1000) - 60
    send(tick(2, 9824, { id: now + 1, at: now, time: lastValue, volume: null, qty: 0, marketOpen: false }))
    expect(screen.getByText('Market closed.').parentElement).toHaveTextContent(/Last price at /)
    expect(fact('Gold Petal Jan, MCX')).toHaveTextContent('9,824')
  })
})

describe('open trades', () => {
  const trades = [
    trade({ stop: 9750, trails: true, target: null }),
    trade({ tradeKey: 'gp-2', strategyName: 'ORB', side: 'sell', qty: 2, entry: 9850, stop: 9840 }),
  ]

  it('has each trade with its levels, the points to its stop and its result', async () => {
    await open(snapshot([instrument({ trades })]))
    const table = screen.getByRole('table', { name: 'Open trades, Gold Petal' })
    const cells = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((row) => [...row.children].map((cell) => cell.textContent.trim()))
    expect(cells).toEqual([
      ['Buy HAB', '3', '9,800', '9,750', 'Trails', '70', '+0.40R', '+₹60'],
      ['Sell ORB', '2', '9,850', '9,840', '9,900', '20', '+0.60R', '+₹60'],
    ])
  })

  it('is a card per trade on a phone, which opens the same details', async () => {
    onScreen('phone')
    await open(snapshot([instrument({ trades })]))
    expect(screen.queryByRole('table', { name: /^Open trades/ })).toBeNull()
    const card = screen.getByRole('button', { name: 'Sell 2 g, ORB, +₹60' })
    expect(card).toHaveTextContent('Entry 9,850')
    expect(card).toHaveTextContent('Points to stop 20')
    await userEvent.click(card)
    expect(screen.getByRole('complementary', { name: 'Trade details' })).toHaveTextContent('Sell 2 g, ORB')
  })
})

describe('next entries on a small screen', () => {
  const plan = {
    ...{ strategyId: 'any-strategy', strategyName: 'Breakout', candle: '5m', note: '', heldBack: true },
    trigger: 'candle_close' as const,
  }

  it('is a list from the highest price down, with the price now between them', async () => {
    onScreen('phone')
    const plannedEntries = [
      { ...plan, side: 'sell' as const, price: 9790 },
      { ...plan, side: 'buy' as const, price: 9850 },
    ]
    await open(snapshot([instrument({ trades: [], plannedEntries })]))
    const panel = screen.getByRole('region', { name: 'Next entries' })
    expect(panel).toHaveTextContent('On hold')
    expect(
      within(panel)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Buy above 9,850Breakout, 5m candle must close there+30away',
      'Price now 9,820',
      'Sell below 9,790Breakout, 5m candle must close there−30away',
    ])
  })
})

describe('market today', () => {
  it('has the spread, what was traded and the days left, and leaves out what is not known', async () => {
    await open(snapshot([instrument({ trades: [], contractDaysLeft: 3 })]))
    const panel = () => screen.getByRole('region', { name: 'Market today' })
    expect(panel()).toHaveTextContent('Contract3 trading days left')
    expect(panel()).not.toHaveTextContent('Spread')
    send(tick(1, 9823, { volume: 111038 }))
    expect(panel()).toHaveTextContent('Spread2 points')
    expect(panel()).toHaveTextContent('Traded1,11,038 g')
  })
})

describe('Open a tab', () => {
  const listed = (instrumentId: string, name: string, exchange: string) => ({
    ...{ instrumentId, name, exchange, description: name, priceDecimals: 0 },
    ...{ lastDay: '2026-12-24', last: 100, prevClose: 100 },
  })

  it('can show one exchange only, and says which strategy trades an instrument', async () => {
    await open(quiet, {
      'GET /api/v1/strategies': [PLAN_B],
      'GET /api/v1/charts': [
        listed('NSE-NIFTY50-INDEX', 'Nifty 50', 'NSE'),
        listed('MCX-SILVER', 'Silver', 'MCX'),
      ],
    })
    await userEvent.click(screen.getByRole('button', { name: 'Open a tab' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Open a tab' }))
    const names = () => dialog.getAllByRole('listitem').map((item) => item.querySelector('b')?.textContent)
    await waitFor(() => {
      expect(names()).toEqual(['Gold Petal', 'Nifty 50', 'Silver']) // what a strategy trades is first
    })
    expect(dialog.getByText('Traded by Gold Petal Plan B')).toBeInTheDocument()
    await userEvent.click(dialog.getByRole('button', { name: 'NSE' }))
    expect(names()).toEqual(['Nifty 50'])
  })
})

describe('the best bids and asks', () => {
  const depthRows = () =>
    within(within(screen.getByRole('region', { name: 'Bids and asks' })).getByRole('table'))
      .getAllByRole('row')
      .slice(1)
      .map((row) => [...row.querySelectorAll('.number')].map((cell) => cell.textContent))

  it('shows the best 5, and each change at once, also without a trade', async () => {
    await open(quiet)
    expect(screen.getByRole('region', { name: 'Bids and asks' })).toHaveTextContent('No bids and asks yet')
    sendDepth(depth(12396))
    expect(depthRows()).toHaveLength(5)
    expect(depthRows()[0]).toEqual(['10', '12,396', '12,399', '10'])
    expect(depthRows()[4]).toEqual(['14', '12,392', '12,403', '14'])
    sendDepth(depth(12397))
    expect(depthRows()[0]?.[1]).toBe('12,397')
    send(tick(1, 9823)) // a tick alone leaves them as they are
    expect(depthRows()[0]?.[1]).toBe('12,397')
  })

  it('shows 5 at most, and a dash where one side is shorter', async () => {
    await open(quiet)
    sendDepth(depth(12396, {}, 20))
    expect(depthRows()).toHaveLength(5)
    sendDepth(depth(12396, { asks: [{ price: 12399, qty: 1500, orders: null }] }))
    expect(depthRows()[0]?.slice(2)).toEqual(['12,399', '1,500'])
    expect(depthRows()[1]?.slice(2)).toEqual(['–', '–'])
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
    expect(depthRows()[0]).toEqual(['10', '5,100.50', '5,103.50', '10'])
  })

  it('adds up how much waits to buy and to sell', async () => {
    await open(quiet)
    sendDepth(depth(12396))
    const panel = screen.getByRole('region', { name: 'Bids and asks' })
    expect(panel).toHaveTextContent('60 g to buy') // 10 + 11 + 12 + 13 + 14
    expect(panel).toHaveTextContent('60 g to sell')
  })
})
