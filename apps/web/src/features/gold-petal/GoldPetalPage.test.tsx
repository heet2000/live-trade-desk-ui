import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { price } from '@desk/ui-kit/format'
import { mockApi, renderPage } from '../../test/utils'
import { GoldPetalPage } from './GoldPetalPage'
import { EXIT_REASON_LABEL, inr, istMs, ruleName, type GoldPetalSnapshot } from './goldPetal'

vi.mock('@desk/charts', async (orig) => ({
  ...(await orig<typeof import('@desk/charts')>()),
  SeriesChart: () => <div>equity chart</div>,
}))

class FakeSocket {
  static last: FakeSocket | null = null
  onopen: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  onclose: (() => void) | null = null
  url: string
  constructor(url: string) {
    this.url = url
    FakeSocket.last = this
  }
  close() {
    this.onclose?.()
  }
}

const checkpoints = Array.from({ length: 17 }, (_, i) => {
  const minutes = 600 + 30 * i
  return {
    time: `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`,
    price: i < 2 ? 13250 + i : null,
    buyLevel: i < 2 ? 13370 : null,
    sellLevel: i < 2 ? 13130 : null,
    zone: i === 0 ? ('BUY' as const) : ('NONE' as const),
    valid: true,
    pending: null,
    openTrade: i === 0 ? 'GP-2026-12-23-1000' : null,
    tradedToday: i === 0,
  }
})

function snap(openPnl: number, state: GoldPetalSnapshot['status']['state'] = 'live'): GoldPetalSnapshot {
  return {
    paper: true,
    generatedAt: '2026-12-23T10:40:00Z',
    strategyId: 'gold-petal-plan-b',
    strategyVersion: 1,
    status: {
      state,
      message: state === 'login_needed' ? 'Log in to FYERS for today' : 'Live',
      marketOpen: true,
      paused: false,
      warnings: [],
    },
    instrument: {
      name: 'MCX Gold Petal (1 g)',
      contract: 'MCX:GOLDPETAL26DECFUT',
      expiry: '2026-12-31',
      session: '0900-2355',
      price: 13400,
      priceIsLive: true,
    },
    today: {
      day: '2026-12-23',
      atr: 200,
      atr20: 190,
      oneR: 200,
      daysLeft: 6,
      canTrade: true,
      firstCandle: '09:00',
      close: '23:55',
      lastSignalClose: '23:20',
      checkpoints,
      mrb: {
        rangeStart: '09:00',
        rangeEnd: '09:30',
        lastEntry: '22:55',
        rangeHigh: 13250,
        rangeLow: 13150,
        rangeCandles: 6,
        buyLevel: 13345,
        sellLevel: 13055,
        oneR: 190,
        done: true,
        state: 'Traded today: BUY at 13345',
      },
      trend: {
        lastClose: 13240,
        average20: 13100,
        signal: true,
        blocked: false,
        openTrade: 'GP-2026-12-23-TREND',
        stop: 12862,
        state: 'Bought today at 13,242.00',
      },
    },
    account: {
      startedOn: '2026-12-23',
      capital: 100000,
      cash: 100000,
      realizedPnl: 0,
      todayRealizedPnl: 0,
      openPnl,
      equity: 100000 + openPnl,
      marginUsed: 4050,
      marginLimit: 60000,
      openTrades: 3,
    },
    positions: [
      {
        id: 'GP-2026-12-23-1000',
        strategy: 'HAB',
        checkpoint: '10:00',
        side: 'BUY',
        grams: 2,
        contract: 'MCX:GOLDPETAL26DECFUT',
        entryPrice: 13300,
        openedAt: '2026-12-23T10:05:00',
        oneR: 200,
        atr: 200,
        stop: 13100,
        firstStop: 13100,
        stopKind: 'SL',
        bestPrice: 13400,
        bestR: 0.6,
        target: null,
        trailStep: null,
        lockedR: 0,
        daysHeld: 1,
        maxDays: 7,
        entryCost: 4,
        margin: 2700,
        price: 13400,
        openPnl,
        openR: 0.6,
        pnlIfClosed: openPnl - 10,
        distanceToStop: 260,
        distanceToTarget: null,
        stopTouched: false,
      },
      {
        id: 'GP-2026-12-23-MRB',
        strategy: 'MRB',
        checkpoint: 'MRB',
        side: 'BUY',
        grams: 1,
        contract: 'MCX:GOLDPETAL26DECFUT',
        entryPrice: 13345,
        openedAt: '2026-12-23T09:40:00',
        oneR: 190,
        atr: 190,
        stop: 13155,
        firstStop: 13155,
        stopKind: 'SL',
        bestPrice: 13410,
        bestR: 0.3,
        target: 13915,
        trailStep: null,
        lockedR: null,
        daysHeld: 1,
        maxDays: 7,
        entryCost: 2,
        margin: 1350,
        price: 13400,
        openPnl: 0,
        openR: 0.3,
        pnlIfClosed: -5,
        distanceToStop: 245,
        distanceToTarget: 515,
        stopTouched: false,
      },
      {
        id: 'GP-2026-12-23-TREND',
        strategy: 'TREND',
        checkpoint: 'Trend',
        side: 'BUY',
        grams: 5,
        contract: 'MCX:GOLDPETAL26DECFUT',
        entryPrice: 13242,
        openedAt: '2026-12-23T09:00:00',
        oneR: 380,
        atr: 190,
        stop: 12862,
        firstStop: 12862,
        stopKind: 'SL',
        bestPrice: 13242,
        bestR: 0,
        target: null,
        trailStep: null,
        lockedR: null,
        daysHeld: 9,
        maxDays: null,
        entryCost: 10,
        margin: 6787,
        price: 13400,
        openPnl: 780,
        openR: 0.4,
        pnlIfClosed: 760,
        distanceToStop: 538,
        distanceToTarget: null,
        stopTouched: false,
      },
    ],
  }
}

function api(first: GoldPetalSnapshot) {
  return mockApi({
    'GET /api/v1/gold-petal/snapshot': first,
    'GET /api/v1/gold-petal/trades': [
      {
        tradeId: 'GP-2026-12-22-1030',
        strategy: 'HAB',
        checkpoint: '10:30',
        side: 'SELL',
        contract: 'MCX:GOLDPETAL26DECFUT',
        grams: 1,
        entryAt: '2026-12-22T05:05:00Z',
        entryPrice: 13300,
        exitAt: '2026-12-22T09:00:00Z',
        exitPrice: 13200,
        exitReason: 'Trailing SL',
        atr: 200,
        oneR: 160,
        firstStop: 13460,
        lastStop: 13250,
        bestPrice: 13150,
        target: null,
        entryCost: 3,
        exitCost: 3,
        pnl: 94,
        rMultiple: 0.6,
        daysHeld: 1,
      },
    ],
    'GET /api/v1/gold-petal/events': [
      {
        eventKey: 'k1',
        kind: 'skip',
        at: '2026-12-23T05:00:00Z',
        checkpoint: '10:30',
        side: 'BUY',
        message: 'BUY signal from checkpoint 10:30 skipped: margin limit',
      },
    ],
    'GET /api/v1/gold-petal/performance': {
      startedOn: '2026-12-22',
      capital: 100000,
      equity: 100094,
      totalReturnPct: 0.094,
      cagrPct: null,
      maxDrawdownPct: 0,
      sharpe: null,
      trades: 1,
      winRatePct: 100,
      profitFactor: null,
      averageR: 0.6,
      byStrategy: [
        { strategy: 'HAB', trades: 1, winRatePct: 100, profitFactor: null, averageR: 0.6, pnl: 94 },
        { strategy: 'MRB', trades: 0, winRatePct: null, profitFactor: null, averageR: null, pnl: 0 },
        { strategy: 'TREND', trades: 0, winRatePct: null, profitFactor: null, averageR: null, pnl: 0 },
      ],
      curve: [
        { day: '2026-12-22', equity: 100094, cash: 100094, average20: 13090, openTrades: 0 },
        { day: '2026-12-23', equity: 100294, cash: 100094, average20: 13100, openTrades: 1 },
      ],
    },
  })
}

describe('GoldPetalPage', () => {
  beforeEach(() => {
    vi.stubGlobal('WebSocket', FakeSocket)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows the open trade, updates its P&L from the live socket', async () => {
    api(snap(196))
    renderPage(<GoldPetalPage />)

    expect(await screen.findByTestId('open-pnl')).toHaveTextContent(inr(196, true))
    const rows = screen.getAllByTestId('position-row')
    expect(rows.map((r) => r.querySelector('td')?.textContent)).toEqual(['HAB 10:00', 'MRB', 'Trend'])
    expect(rows[1]).toHaveTextContent(`target ${price(13915)}`)
    expect(rows[1]).toHaveTextContent('1 of 7')
    expect(rows[2]?.querySelectorAll('td')[10]?.textContent).toBe('9') // the Trend Trade has no day limit
    expect(screen.getByTestId('mrb-state')).toHaveTextContent('Traded today: BUY at 13345')
    expect(screen.getByTestId('trend-state')).toHaveTextContent('Bought today at 13,242.00')
    expect(screen.getByRole('region', { name: 'Trend Trade' })).toHaveTextContent(
      `Last close ${price(13240)} above the average ${price(13100)}`,
    )
    expect(screen.getByTestId('day-type')).toHaveTextContent('Trading day')
    expect(screen.getByRole('table', { name: 'Checkpoints' }).querySelectorAll('tbody tr')).toHaveLength(17)
    expect(await screen.findByText('Trailing stop')).toBeInTheDocument()
    expect(await screen.findByText(/skipped: margin limit/)).toBeInTheDocument()
    expect(await screen.findByText('equity chart')).toBeInTheDocument()
    expect(await screen.findByText('HAB 10:30')).toBeInTheDocument()
    const byStrategy = screen.getByRole('table', { name: 'Results by strategy' })
    expect(byStrategy.querySelectorAll('tbody tr')).toHaveLength(3)
    expect(byStrategy).toHaveTextContent('Trend Trade · 20-day average')
    // the results come first on the page, above the live trades
    const headings = screen.getAllByRole('heading').map((h) => h.textContent)
    expect(headings.indexOf('Results')).toBeLessThan(headings.indexOf('Open trades'))

    expect(FakeSocket.last?.url).toMatch(/\/api\/v1\/gold-petal\/live$/)
    act(() => {
      FakeSocket.last?.onopen?.()
      FakeSocket.last?.onmessage?.({ data: JSON.stringify(snap(-150)) })
    })
    expect(screen.getByTestId('open-pnl')).toHaveTextContent(inr(-150, true))
    // view only: the strategy is paused and resumed in the backend, not here
    expect(screen.queryByRole('button', { name: 'Pause new entries' })).not.toBeInTheDocument()
  })

  it('says when the contract is in its last 5 days', async () => {
    const last = snap(0)
    api({ ...last, today: last.today && { ...last.today, canTrade: false, daysLeft: 4 } })
    renderPage(<GoldPetalPage />)
    expect(await screen.findByTestId('day-type')).toHaveTextContent(
      'Last 5 days of the contract: no new trades',
    )
  })

  it('says when the FYERS login is needed', async () => {
    api(snap(0, 'login_needed'))
    renderPage(<GoldPetalPage />)
    expect(await screen.findByRole('status')).toHaveTextContent('FYERS login needed')
    expect(screen.getByRole('link', { name: 'Open Settings' })).toHaveAttribute('href', '/settings')
  })
})

describe('labels', () => {
  it('names every Plan B rule and exit reason', () => {
    expect(ruleName({ strategy: 'HAB', checkpoint: '10:30' })).toBe('HAB 10:30')
    expect(ruleName({ strategy: 'MRB', checkpoint: 'MRB' })).toBe('MRB')
    expect(ruleName({ strategy: 'TREND', checkpoint: 'Trend' })).toBe('Trend')
    expect(EXIT_REASON_LABEL['Below average']).toBe('Close below 20-day average')
  })
})

describe('formatting', () => {
  it('rupees in Indian grouping and IST wall-clock times', () => {
    expect(inr(100000)).toBe('₹1,00,000.00')
    expect(inr(-1234.5, true)).toBe('−₹1,234.50')
    expect(inr(250, true)).toBe('+₹250.00')
    expect(inr(null)).toBe('–')
    expect(istMs('2026-12-23T10:00:00')).toBe(Date.parse('2026-12-23T04:30:00Z'))
  })
})
