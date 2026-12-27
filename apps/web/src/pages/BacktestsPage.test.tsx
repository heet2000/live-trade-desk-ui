import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { mockApi, renderPage } from '../test/utils'
import { runSubtitle, strategyName } from './backtestRun'
import { BacktestsPage } from './BacktestsPage'

// in the shape of the real GET /api/strategies
const strategies = [
  { id: 1, key: 'gold_ab', name: 'Gold A+B (session breakout + trend)', timeframe: '5m + 1d' },
  { id: 3, key: 'gold_petal', name: 'Gold Petal Plan B', timeframe: '1m' },
].map((s) => ({
  ...s,
  status: 'paper',
  deployed_to_paper: true,
  sharpe_oos: null,
  last_run_at: null,
  last_run_id: null,
}))

const run = (id: string, strategy_key: string, created_at: number) => ({
  id,
  strategy_key,
  status: 'failed',
  progress: 1,
  message: '',
  error: 'no data' as string | null,
  created_at,
  finished_at: created_at,
  cached: false,
})
const petalRun = run('r-petal', 'gold_petal', Date.UTC(2026, 11, 21, 9, 5))
const abRun = run('r-ab', 'gold_ab', Date.UTC(2026, 11, 20, 13, 38))
const runs = [petalRun, abRun]
const detail = (r: ReturnType<typeof run>) => ({
  ...r,
  params: {},
  settings: {},
  metrics: { period: { from: '2014-01-01', to: '2026-12-08' } },
  equity: null,
  sensitivity: null,
  walkforward: [],
})

describe('strategyName', () => {
  it("gives the backend's name for the run's strategy key", () => {
    expect(strategyName('gold_petal', strategies)).toBe('Gold Petal Plan B')
  })
  it('falls back to the key when the strategy is not listed or the list is not loaded', () => {
    expect(strategyName('ema_trend', strategies)).toBe('ema_trend')
    expect(strategyName('gold_ab', undefined)).toBe('gold_ab')
  })
})

describe('runSubtitle', () => {
  it('names the strategy, its timeframe and the period, all from the API', () => {
    expect(runSubtitle('gold_ab', strategies, { from: '2014-01-01', to: '2026-12-08' })).toBe(
      'Gold A+B (session breakout + trend) · 5m + 1d · 2014-01-01 → 2026-12-08',
    )
  })
  it('leaves out what the API has not given', () => {
    expect(runSubtitle('gold_petal', strategies, undefined)).toBe('Gold Petal Plan B · 1m')
    expect(runSubtitle('ema_trend', undefined, {})).toBe('ema_trend')
  })
  it('names no strategy when no run is selected', () => {
    expect(runSubtitle(undefined, strategies, undefined)).toBe('Past backtest runs and their results')
  })
})

describe('BacktestsPage', () => {
  it("shows the selected run's own strategy, never a fixed one", async () => {
    mockApi({
      'GET /api/strategies': strategies,
      'GET /api/backtests': runs,
      'GET /api/backtests/r-petal': detail(petalRun),
    })
    renderPage(<BacktestsPage />, '/backtests', '/backtests?run=r-petal')
    expect(await screen.findByText('Gold Petal Plan B · 1m · 2014-01-01 → 2026-12-08')).toBeInTheDocument()
    expect(screen.queryByText(/Gold A\+B/, { selector: 'p, span, div' })).not.toBeInTheDocument()
  })

  it('names each run by its strategy in the run picker', async () => {
    mockApi({
      'GET /api/strategies': strategies,
      'GET /api/backtests': runs,
      'GET /api/backtests/r-ab': detail(abRun),
    })
    renderPage(<BacktestsPage />, '/backtests', '/backtests?run=r-ab')
    const picker = await screen.findByRole('combobox', { name: 'Previous runs' })
    expect(
      await screen.findByRole('option', { name: '2026-12-21 09:05 · Gold Petal Plan B · failed' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('option', { name: '2026-12-20 13:38 · Gold A+B (session breakout + trend) · failed' }),
    ).toBeInTheDocument()
    expect(picker).toHaveValue('r-ab')
  })
})

describe('BacktestsPage results', () => {
  const done = {
    ...run('r-done', 'gold_ab', Date.UTC(2026, 11, 20, 13, 38)),
    status: 'done',
    error: null,
  }
  const result = {
    ...detail(done),
    metrics: {
      period: { from: '2014-01-01', to: '2026-12-08' },
      overall: {
        net_return_pct: 440.9,
        cagr_pct: 13.9,
        max_drawdown_pct: -23.7,
        recovery_days: null,
        profit_factor: 1.38,
        win_rate_pct: 46.9,
        avg_win_r: 0.7,
        trades: 30,
        trades_per_week: 3.4,
      },
      in_sample: { sharpe: 0.69 },
      out_of_sample: { net_return_pct: 164.8, sharpe: 1.2 },
      walk_forward: { oos_sharpe: 1.08, windows: 10 },
    },
    walkforward: [
      {
        idx: 0,
        train_from: '2014-01-01',
        train_to: '2016-12-31',
        test_from: '2017-01-01',
        test_to: '2017-12-31',
        chosen_params: { b_high_lookback: 5, b_low_lookback: 15 },
        test_return: -3,
        test_sharpe: -0.2,
        test_max_dd: -9.7,
        test_trades: 164,
      },
    ],
  }
  const trade = (seq: number) => ({
    id: seq + 1,
    seq,
    entry_time: Date.UTC(2017, 0, 3, 14, 0),
    exit_time: Date.UTC(2017, 0, 3, 16, 0),
    tag: 'A',
    side: 'buy',
    entry_price: 1150.5,
    exit_price: 1155.5,
    size_oz: 10,
    r_multiple: 1.2,
    pnl: 50,
    exit_reason: 'target',
    in_sample: seq === 0,
  })

  it('shows the summary, the walk-forward windows and pages through the trades', async () => {
    const calls = mockApi({
      'GET /api/strategies': strategies,
      'GET /api/backtests': [done],
      'GET /api/backtests/r-done': result,
      'GET /api/backtests/r-done/trades': (url: string) =>
        url.includes('offset=25') ? { items: [trade(25)], total: 30 } : { items: [trade(0)], total: 30 },
    })
    renderPage(<BacktestsPage />, '/backtests')

    expect(
      await screen.findByText('Gold A+B (session breakout + trend) · 5m + 1d · 2014-01-01 → 2026-12-08'),
    ).toBeInTheDocument()
    const summary = screen.getByRole('region', { name: 'Backtest summary' })
    expect(within(summary).getByText('Not yet recovered')).toBeInTheDocument()
    expect(within(summary).getByText(/10 WF windows/)).toBeInTheDocument()
    expect(screen.getByText('5 / 15')).toBeInTheDocument()

    expect(await screen.findByText('1–25 of 30')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('26–30 of 30')).toBeInTheDocument()
    expect(await screen.findByText('26')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    expect(calls.some((c) => c.url.endsWith('/api/backtests/r-done/trades?offset=25&limit=25'))).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(await screen.findByText('1–25 of 30')).toBeInTheDocument()
  })

  it('names a run by its key while the strategy list cannot be read, and says when there are no runs', async () => {
    mockApi({ 'GET /api/backtests': [done], 'GET /api/backtests/r-done': result })
    const { unmount } = renderPage(<BacktestsPage />, '/backtests')
    expect(await screen.findByText('gold_ab · 2014-01-01 → 2026-12-08')).toBeInTheDocument()
    unmount()

    mockApi({ 'GET /api/strategies': strategies, 'GET /api/backtests': [] })
    renderPage(<BacktestsPage />, '/backtests')
    expect(await screen.findByText(/No backtests yet/)).toBeInTheDocument()
    expect(screen.getByText('Past backtest runs and their results')).toBeInTheDocument()
  })
})
