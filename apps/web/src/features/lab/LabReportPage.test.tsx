import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { mockApi, renderPage } from '../../test/utils'
import type { BacktestReport } from './lab'
import { LabReportPage } from './LabReportPage'

vi.mock('@desk/charts', async (orig) => ({
  ...(await orig<typeof import('@desk/charts')>()),
  SeriesChart: () => <div>equity chart</div>,
}))

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e'
const PATTERN = '/strategies/:strategyId/backtests/:backtestId'
const URL_ = `/strategies/xau-ema-trend-15m/backtests/${ID}`

const report: BacktestReport = {
  backtestId: ID,
  strategyId: 'xau-ema-trend-15m',
  strategyVersion: 1,
  strategyName: 'XAU/USD EMA trend',
  instrumentId: 'FX:XAUUSD',
  status: 'done',
  progress: 1,
  message: 'done',
  error: null,
  note: 'lab test',
  cached: false,
  createdAt: '2026-12-20T10:00:00Z',
  startedAt: '2026-12-20T10:00:01Z',
  finishedAt: '2026-12-20T10:00:05Z',
  period: { from: '2024-01-01', to: '2024-05-29' },
  headline: null,
  params: { fast: 10 },
  settings: {},
  tradeCount: 2,
  metrics: {
    overall: { net_return_pct: 4.2, sharpe: 1.2, trades: 2, end_value: 10420, max_drawdown_pct: -2.5 },
    in_sample: { net_return_pct: 3, until: '2024-04-01', trades: 1 },
    out_of_sample: { net_return_pct: 1.2, from: '2024-04-01', trades: 1 },
    monthly: { '2024-01': 1.5, '2024-02': -0.5 },
    exits: { EMA: { tp: { trades: 1, pnl: 500 }, sl: { trades: 1, pnl: -80 } } },
    period: { from: '2024-01-01', to: '2024-05-29' },
  },
  equity: {
    day: ['2024-01-01', '2024-01-02'],
    balance: [10000, 10420],
    drawdown_pct: [0, 0],
    buy_and_hold: [10000, 10100],
    split_day: '2024-04-01',
  },
  sensitivity: {
    x: 'fast',
    y: 'slow',
    x_values: [8, 10],
    y_values: [30],
    current: [10, 30],
    sharpe: [[0.4], [1.2]],
  },
  robustness: {
    timeframe_scan: {
      supported: true,
      in_sample_until: '2024-04-01',
      rows: [
        {
          timeframe: '15m',
          current: true,
          trades: 1,
          net_return_pct: 3,
          sharpe: 1.1,
          max_drawdown_pct: -1,
          profit_factor: 2,
        },
        {
          timeframe: '1h',
          current: false,
          trades: 0,
          net_return_pct: 0,
          sharpe: null,
          max_drawdown_pct: 0,
          profit_factor: null,
        },
      ],
    },
    walk_forward: {
      summary: { windows: 1, optimized: true, oos_sharpe: 0.8, oos_return_pct: 1.5, positive_windows: 1 },
      windows: [
        {
          idx: 0,
          train_from: '2024-01-01',
          train_to: '2024-02-29',
          test_from: '2024-03-01',
          test_to: '2024-03-31',
          chosen_params: { fast: 8, slow: 30 },
          train_sharpe: 1,
          test_return_pct: 1.5,
          test_sharpe: 0.8,
          test_max_dd_pct: -1,
          test_trades: 1,
        },
      ],
    },
    monte_carlo: {
      runs: 200,
      trades: 2,
      final_return_pct: { p5: -3, p25: 0, p50: 2, p75: 4, p95: 6 },
      max_drawdown_pct: { p5: -6, p25: -4, p50: -2, p75: -1, p95: 0 },
      prob_loss_pct: 25,
      prob_dd_worse_pct: { '10': 0 },
      histogram: { edges: [-3, 0, 6], counts: [50, 150] },
    },
  },
}

const trade = (seq: number) => ({
  seq,
  tag: 'EMA-TREND',
  side: 1,
  entryAt: '2024-02-01T10:00:00Z',
  entryPrice: 2000,
  exitAt: '2024-02-01T12:00:00Z',
  exitPrice: 2010,
  stop: 1990,
  target: 2020,
  risk: 10,
  size: 5,
  rMultiple: 1,
  pnl: 50,
  balanceBefore: 10000,
  riskPct: 0.5,
  exitReason: 'tp',
  inSample: true,
  signal: '',
})

describe('Backtest report', () => {
  it('shows the KPIs, robustness, monthly table, PDF link and pages the trades', async () => {
    const calls = mockApi({
      [`GET /api/v1/strategies/xau-ema-trend-15m/backtests/${ID}`]: report,
      [`GET /api/v1/strategies/xau-ema-trend-15m/backtests/${ID}/trades`]: (url: string) =>
        url.includes('cursor=0')
          ? { items: [trade(1)], nextCursor: null, total: 2 }
          : { items: [trade(0)], nextCursor: 0, total: 2 },
    })
    renderPage(<LabReportPage />, PATTERN, URL_)
    const kpis = await screen.findByRole('region', { name: 'Key numbers' })
    expect(within(kpis).getByText('+4.2%')).toBeInTheDocument()
    expect(within(kpis).getByText('10,420.00')).toBeInTheDocument()
    expect(screen.getByText('15m (current)')).toBeInTheDocument()
    expect(screen.getByText(/In-sample only \(until 2024-04-01\)/)).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Monte Carlo percentiles' })).toHaveTextContent('+2.0%')
    expect(screen.getByRole('table', { name: 'Sharpe by fast and slow' })).toBeInTheDocument()
    expect(screen.getByText('fast=8, slow=30')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Monthly returns heatmap' })).toHaveTextContent('−0.5%')
    expect(screen.getByRole('link', { name: 'Export PDF' })).toHaveAttribute(
      'href',
      `/api/v1/strategies/xau-ema-trend-15m/backtests/${ID}/report.pdf`,
    )
    expect(await screen.findByText('1 of 2 shown')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await screen.findByText('2 of 2 shown')).toBeInTheDocument()
    expect(calls.some((c) => c.url.includes('/trades?limit=100&cursor=0'))).toBe(true)
  })

  it('shows progress while the run is going, and the error when it failed', async () => {
    mockApi({
      [`GET /api/v1/strategies/xau-ema-trend-15m/backtests/${ID}`]: {
        ...report,
        status: 'running',
        progress: 0.4,
        message: 'sensitivity grid 2/4',
        metrics: null,
      },
    })
    renderPage(<LabReportPage />, PATTERN, URL_)
    expect(await screen.findByRole('progressbar', { name: 'sensitivity grid 2/4' })).toHaveAttribute(
      'aria-valuenow',
      '40',
    )
    expect(screen.queryByRole('link', { name: 'Export PDF' })).toBeNull()
  })

  it('shows why a run failed', async () => {
    mockApi({
      [`GET /api/v1/strategies/xau-ema-trend-15m/backtests/${ID}`]: {
        ...report,
        status: 'failed',
        error: 'ValueError: no candles in the selected period',
        metrics: null,
      },
    })
    renderPage(<LabReportPage />, PATTERN, URL_)
    expect(await screen.findByRole('alert')).toHaveTextContent('no candles in the selected period')
  })
})

describe('Suggestions', () => {
  it('shows the backend suggestions with their out-of-sample verdicts, view only', async () => {
    const calls = mockApi({
      [`GET /api/v1/strategies/xau-ema-trend-15m/backtests/${ID}`]: report,
      [`GET /api/v1/strategies/xau-ema-trend-15m/backtests/${ID}/trades`]: {
        items: [],
        nextCursor: null,
        total: 0,
      },
      [`GET /api/v1/strategies/xau-ema-trend-15m/backtests/${ID}/suggestions`]: {
        status: 'done',
        source: 'grid',
        baseline: {
          in_sample: { sharpe: 0.5, net_return_pct: 2, trades: 10 },
          out_of_sample: { sharpe: 0.3, net_return_pct: 1, trades: 5 },
        },
        items: [
          {
            changes: { fast: 8 },
            from: { fast: 10 },
            why: 'Best in-sample Sharpe',
            in_sample: { sharpe: 0.9, net_return_pct: 4, trades: 11 },
            out_of_sample: { sharpe: 0.1, net_return_pct: -1, trades: 6 },
            label: 'likely overfit',
          },
        ],
      },
    })
    renderPage(<LabReportPage />, PATTERN, URL_)
    const table = await screen.findByRole('table', { name: 'Suggested changes' })
    expect(table).toHaveTextContent('fast 10 → 8')
    expect(table).toHaveTextContent('likely overfit')
    expect(table).toHaveTextContent('source: grid')
    expect(within(table).queryByRole('button')).toBeNull()
    expect(screen.queryByRole('button', { name: /Suggest/ })).toBeNull()
    expect(calls.every((c) => c.method === 'GET')).toBe(true)
  })
})
