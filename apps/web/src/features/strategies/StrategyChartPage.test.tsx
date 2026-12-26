import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DeskStream, useDesk } from '@desk/live-stream'
import type { StrategyTabSnapshot } from '@desk/live-stream'
import { mockApi } from '../../test/utils'
import { DeskStreamContext } from '../../shared/stream'
import { StrategyChartPage } from './StrategyChartPage'

vi.mock('@desk/charts', () => ({
  StrategyChart: ({ strategyId, timeframe }: { strategyId: string; timeframe: string }) => (
    <div>
      chart {strategyId} {timeframe}
    </div>
  ),
}))

const tab: StrategyTabSnapshot = {
  strategy: {
    strategyId: 'xau-ema-trend-15m',
    name: 'XAU EMA trend 15m',
    state: 'PAPER_TRADING',
    version: 1,
    timeframe: '15m',
    liveTimeframes: ['5m', '15m', '1h', '4h'],
  },
  deployment: {
    deploymentId: 'd',
    strategyId: 'xau-ema-trend-15m',
    strategyVersion: 1,
    instrumentId: 'FX:XAUUSD',
    mode: 'paper',
    capital: 10_000,
    currency: 'USD',
    status: 'running',
    statusReason: '',
    balance: 10_020,
    simTime: '2024-03-01T12:00:00Z',
  },
  instrument: {
    instrumentId: 'FX:XAUUSD',
    symbol: 'XAUUSD',
    name: 'Gold spot',
    currency: 'USD',
    tickSize: 0.01,
    calendarId: 'FX',
  },
  bars: { timeframe: '15m', candles: [{ t: 1_709_290_800, o: 1, h: 2, l: 0.5, c: 1.5 }], forming: null },
  markers: [],
  positions: [
    {
      positionKey: 'k1',
      tag: 'EMA-TREND',
      side: 1,
      qty: 2,
      entry: 2040,
      stop: 2030,
      target: 2070,
      mtm: 12.5,
      r: 0.6,
      openedAt: '2024-03-01T10:00:00Z',
    },
  ],
  levels: [{ positionKey: 'k1', tag: 'EMA-TREND', side: 1, entry: 2040, stop: 2030, target: 2070 }],
  pnl: {
    realized: 20,
    mtm: 12.5,
    dayPnl: 32.5,
    costs: 1,
    riskUsedPct: 8,
    status: 'running',
    lastPrice: 2046.25,
  },
  orders: [],
  signals: [],
  today: [],
  asOf: '2024-03-01T12:00:00Z',
}

function renderTab(stream: DeskStream) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(
    [{ path: '/strategies/:strategyId/chart', Component: StrategyChartPage }],
    {
      initialEntries: ['/strategies/xau-ema-trend-15m/chart'],
    },
  )
  render(
    <QueryClientProvider client={qc}>
      <DeskStreamContext.Provider value={stream}>
        <RouterProvider router={router} />
      </DeskStreamContext.Provider>
    </QueryClientProvider>,
  )
}

describe('strategy live chart', () => {
  beforeEach(() => {
    useDesk.getState().reset()
  })

  it('shows the position, P&L and chart, subscribes to the strategy channels, follows the timeframe', async () => {
    const calls = mockApi({
      'GET /api/v1/bff/strategies/xau-ema-trend-15m/tab': tab,
    })
    const stream = new DeskStream({ worker: false })
    const subscribe = vi.spyOn(stream, 'subscribe')
    renderTab(stream)
    expect(await screen.findByRole('heading', { name: 'XAU EMA trend 15m' })).toBeInTheDocument()
    expect(screen.getByText('chart xau-ema-trend-15m 15m')).toBeInTheDocument()
    const positions = screen.getByRole('region', { name: 'Open positions' })
    expect(within(positions).getByText('2,030.00')).toBeInTheDocument()
    expect(within(positions).getByText('+0.6R')).toBeInTheDocument()
    expect(screen.getByText('+32.50 USD')).toBeInTheDocument()
    expect(subscribe).toHaveBeenCalledWith(expect.arrayContaining(['strategy:xau-ema-trend-15m:bars:15m']))

    // live P&L from the stream replaces the snapshot's
    useDesk
      .getState()
      .applyFrames([{ ch: 'strategy:xau-ema-trend-15m:pnl', type: 'delta', data: { dayPnl: -4 } }])
    expect(await screen.findByText('−4.00 USD')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '1h' }))
    await waitFor(() => {
      expect(screen.getByText('chart xau-ema-trend-15m 1h')).toBeInTheDocument()
    })
    expect(calls.some((c) => c.url.endsWith('/tab?timeframe=1h'))).toBe(true)
  })

  it('is view only: no kill switch on the strategy (the rail has one for everything)', async () => {
    const calls = mockApi({ 'GET /api/v1/bff/strategies/xau-ema-trend-15m/tab': tab })
    renderTab(new DeskStream({ worker: false }))
    expect(await screen.findByRole('heading', { name: 'XAU EMA trend 15m' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Kill switch' })).toBeNull()
    expect(calls.every((c) => c.method === 'GET')).toBe(true)
  })
})
