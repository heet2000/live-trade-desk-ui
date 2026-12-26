import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { mockApi, renderPage } from '../../test/utils'
import { LifecyclePage } from './LifecyclePage'
import { stepIndex, type GateReport } from './lifecycle'

const SID = 'ema-gated'
const PATTERN = '/strategies/:strategyId/lifecycle'
const URL_ = `/strategies/${SID}/lifecycle`
const API = `/api/v1/strategies/${SID}`

const gate = (key: string, label: string, actual: string, passed: boolean | null, rule = 'x') => ({
  key,
  label,
  actual,
  passed,
  rule,
  value: null,
})

const effective = {
  min_trades: 100,
  max_drawdown_pct: 25,
  min_profit_factor: 1.3,
  min_oos_sharpe: 0.8,
  min_oos_return_pct: 0,
  min_paper_days: 20,
  drift_min_trades: 10,
  drift_win_rate_pts: 15,
  drift_expectancy_r: 0.5,
  drift_trades_ratio: 2,
  drift_drawdown_ratio: 1.5,
}

const report: GateReport = {
  strategyId: SID,
  name: 'EMA gated',
  version: 1,
  state: 'BACKTESTED',
  pausedFrom: null,
  settings: {
    effective,
    defaults: effective,
    overrides: {},
    titles: { min_trades: 'Trades in the backtest' },
  },
  backtest: {
    backtestId: '0f8fad5b-d9cb-469f-a165-70867728950e',
    version: 1,
    finishedAt: null,
    note: 'full run',
  },
  backtestGates: [
    gate('min_trades', 'Trades in the backtest', '131', true, 'at least 100'),
    gate('max_drawdown', 'Max drawdown in the backtest', '6.5%', true, 'at most 25%'),
    gate('min_profit_factor', 'Profit factor', '1.06', false, 'at least 1.3'),
    gate('out_of_sample', 'Out-of-sample result', 'Sharpe 1.77, return +4.6%', true),
  ],
  canApprove: false,
  blockers: ['Profit factor: 1.06 (needs at least 1.3)'],
  approval: null,
  instruments: [{ instrumentId: 'FX:XAUUSD', name: 'Gold spot', currency: 'USD' }],
  runningDeployments: 0,
  paperDays: 0,
  driftStatus: 'none',
  liveGates: [],
  liveTradingEnabled: false,
}

const audit = [
  {
    id: 2,
    version: 1,
    fromState: 'SPEC_CONFIRMED',
    toState: 'BACKTESTED',
    actor: 'system',
    reason: 'full backtest saved (full run)',
    gateResults: {},
    changedAt: '2026-12-20T10:00:00Z',
  },
]

describe('lifecycle helpers', () => {
  it('places a paused strategy on the step it was paused from', () => {
    expect(stepIndex('BACKTESTED', null)).toBe(2)
    expect(stepIndex('PAUSED', 'PAPER_TRADING')).toBe(4)
    expect(stepIndex('RETIRED', null)).toBe(-1)
  })
})

describe('Lifecycle page', () => {
  it('shows each gate value, with no buttons to change the strategy', async () => {
    mockApi({ [`GET ${API}/gates`]: report, [`GET ${API}/audit`]: audit, 'GET /api/v1/alerts': [] })
    renderPage(<LifecyclePage />, PATTERN, URL_)
    const steps = await screen.findByRole('list', { name: 'Lifecycle' })
    expect(within(steps).getByText('Backtested').closest('li')).toHaveAttribute('aria-current', 'step')
    expect(within(steps).getByText('Live (locked)')).toBeInTheDocument()
    const gates = screen.getByRole('list', { name: 'Gates to APPROVED' })
    const pf = within(gates).getByText('Profit factor').closest('li')
    expect(pf).toHaveTextContent('1.06')
    expect(within(pf as HTMLElement).getByRole('img')).toHaveAccessibleName('failed')
    expect(within(gates).getByText('Manual approval').closest('li')).toHaveTextContent('waiting')
    expect(screen.getByRole('link', { name: /backtest full run/ })).toHaveAttribute(
      'href',
      `/strategies/${SID}/backtests/${report.backtest?.backtestId ?? ''}`,
    )
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText(/Not approved yet/)).toBeInTheDocument()
    expect(await screen.findByText('Spec confirmed → Backtested')).toBeInTheDocument()
  })

  it('a paper-trading strategy shows its allocation and the LIVE gates, view only', async () => {
    const running: GateReport = {
      ...report,
      state: 'PAPER_TRADING',
      approval: {
        approvalId: '7d0f5c2e-1111-4a2b-9c3d-000000000001',
        version: 1,
        backtestId: null,
        instrumentId: 'FX:XAUUSD',
        capital: 25000,
        currency: 'USD',
        riskLimits: {
          maxRiskPerTradePct: 0.5,
          dailyLossLimitPct: 2,
          maxOpenPositions: 1,
          maxTradesPerDay: 3,
          drawdownHaltPct: 10,
        },
        brokerAccount: 'paper',
        schedule: {},
        scheduleText: 'Mon, Tue, Wed, Thu, Fri · all hours, flat by 16:30 (America/New_York)',
        reason: 'ok',
        approvedBy: 'demo@xauusd-desk.dev',
        approvedAt: '2026-12-20T10:00:00Z',
      },
      liveGates: [
        gate('paper_days', 'Paper trading days', '6', false, 'at least 20'),
        gate('live_switch', 'LIVE switch', 'off', false),
      ],
    }
    const calls = mockApi({
      [`GET ${API}/gates`]: running,
      [`GET ${API}/audit`]: audit,
      'GET /api/v1/alerts': [
        {
          alertId: 1,
          strategyId: SID,
          version: 1,
          kind: 'drift',
          severity: 'warning',
          message: 'EMA gated: paper is drifting from the backtest (Win rate (%))',
          detail: {},
          simTime: null,
          createdAt: '2026-12-20T10:00:00Z',
        },
      ],
    })
    renderPage(<LifecyclePage />, PATTERN, URL_)
    expect(await screen.findByText('1 / 3')).toBeInTheDocument()
    expect(screen.getByText(/flat by 16:30/)).toBeInTheDocument()
    expect(await screen.findByText(/paper is drifting/)).toBeInTheDocument()
    expect(screen.getByText('Paper trading days').closest('li')).toHaveTextContent('6')
    expect(screen.queryByRole('button')).toBeNull()
    expect(calls.every((c) => c.method === 'GET')).toBe(true)
  })
})
