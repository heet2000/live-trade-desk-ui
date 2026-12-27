import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { JournalEntryView } from '@desk/live-stream'
import { mockApi, renderPage } from '../../test/utils'
import { openDrift, toCsv, type JournalStats } from './journal'
import { JournalPage } from './JournalPage'

const entry: JournalEntryView = {
  tradeId: 7,
  deploymentId: 'd',
  strategyId: 'xau-ema-trend-15m',
  strategyVersion: 1,
  mode: 'paper',
  instrumentId: 'FX:XAUUSD',
  tag: 'EMA-TREND',
  side: -1,
  qty: 1.5,
  entryAt: '2024-03-01T10:00:00Z',
  entryPrice: 2050,
  exitAt: '2024-03-01T11:30:00Z',
  exitPrice: 2040,
  exitReason: 'tp',
  rawExitReason: 'target',
  rMultiple: 2,
  maeR: -0.3,
  mfeR: 2.1,
  slippage: 0.1,
  costs: 1.2,
  pnl: 15,
  signal: 'ema9 crossed below ema21',
}
const stats: JournalStats = {
  strategyId: 'xau-ema-trend-15m',
  trades: 4,
  wins: 3,
  winRate: 75,
  pnl: 40,
  costs: 4.8,
  profitFactor: 3.5,
  avgR: 0.9,
  totalR: 3.6,
  bestR: 2,
  worstR: -1,
  avgMaeR: -0.4,
  avgMfeR: 1.6,
  avgMinutes: 95,
  firstExit: '2024-03-01T11:30:00Z',
  lastExit: '2024-03-02T11:30:00Z',
  exitReasons: { tp: 3, sl: 1 },
}

describe('Journal v2', () => {
  it('shows per-strategy stats, the trades and a trade detail; filters go to the API', async () => {
    const calls = mockApi({
      'GET /api/v1/journal/entries': [entry],
      'GET /api/v1/journal/stats': [stats],
      'GET /api/v1/strategies': [],
    })
    renderPage(<JournalPage />)
    const byStrategy = await screen.findByRole('region', { name: 'By strategy' })
    expect(await within(byStrategy).findByText('75.0%')).toBeInTheDocument()
    expect(within(byStrategy).getByText('Target 3')).toBeInTheDocument()
    fireEvent.click(await screen.findByText('EMA-TREND'))
    const detail = screen.getByRole('region', { name: 'Trade detail' })
    expect(within(detail).getByText('ema9 crossed below ema21', { exact: false })).toBeInTheDocument()
    expect(within(detail).getByText('2.10R')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Exit reason'), { target: { value: 'sl' } })
    await screen.findByRole('region', { name: 'By strategy' })
    expect(calls.some((c) => c.url.includes('/api/v1/journal/stats?exitReason=sl'))).toBe(true)
    expect(calls.some((c) => c.url.includes('/api/v1/journal/entries?exitReason=sl&limit=1000'))).toBe(true)
  })

  it('exports the rows as CSV with UTC times', () => {
    const csv = toCsv([{ ...entry, signal: 'a, "b"' }]).split('\n')
    expect(csv[0]?.startsWith('tradeId,strategyId,strategyVersion')).toBe(true)
    expect(csv[1]).toContain('2024-03-01T11:30:00Z')
    expect(csv[1]).toContain(',tp,2,-0.3,2.1,0.1,1.2,15')
  })
})

describe('Journal drift', () => {
  const drift = {
    strategyId: 'ema-gated',
    version: 1,
    status: 'drift',
    note: '',
    backtestId: null,
    paperTrades: 12,
    paperDays: 6,
    since: null,
    until: null,
    metrics: [
      {
        key: 'win_rate',
        label: 'Win rate (%)',
        paper: 0,
        backtest: 41.2,
        limit: 'within 15 points',
        status: 'drift',
      },
      {
        key: 'expectancy_r',
        label: 'Average R per trade',
        paper: -1,
        backtest: 0.1,
        limit: 'at most 0.5 R below',
        status: 'drift',
      },
    ],
  }
  const alert = (alertId: number, strategyId: string, kind: string) => ({
    alertId,
    strategyId,
    version: 1,
    kind,
    severity: 'warning',
    message: `${strategyId}: ${kind}`,
    detail: {},
    simTime: null,
    createdAt: '2026-12-20T10:00:00Z',
  })

  it('keeps only drifts that have not cleared', () => {
    const open = openDrift([alert(3, 'a', 'drift_cleared'), alert(2, 'a', 'drift'), alert(1, 'b', 'drift')])
    expect(open.map((a) => a.strategyId)).toEqual(['b'])
  })

  it('flags drifting strategies and shows the drift of the one picked (from the URL)', async () => {
    mockApi({
      'GET /api/v1/journal/entries': [],
      'GET /api/v1/journal/stats': [],
      'GET /api/v1/strategies': [],
      'GET /api/v1/alerts': [alert(1, 'ema-gated', 'drift')],
      'GET /api/v1/strategies/ema-gated/drift': drift,
    })
    renderPage(<JournalPage />, '/journal', '/journal?strategyId=ema-gated')
    expect(await screen.findByRole('status', { name: 'Drift alert' })).toHaveTextContent('ema-gated: drift')
    const table = await screen.findByRole('table', { name: 'Drift' })
    expect(table).toHaveTextContent('Win rate (%)')
    expect(table).toHaveTextContent('41.20')
    expect(screen.getByText('drifting')).toBeInTheDocument()
    expect(screen.getByText(/12 paper trades over 6 trading days/)).toBeInTheDocument()
  })
})
