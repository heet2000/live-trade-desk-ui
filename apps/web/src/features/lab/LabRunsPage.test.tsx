import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { mockApi, renderPage } from '../../test/utils'
import type { LabOptions } from './lab'
import { LabRunsPage } from './LabRunsPage'

const options: LabOptions = {
  strategyId: 'xau-ema-trend-15m',
  version: 1,
  name: 'XAU/USD EMA trend',
  params: [
    { name: 'fast', title: 'Fast EMA', kind: 'int', value: 20, min: 2, max: 200 },
    { name: 'slow', title: 'Slow EMA', kind: 'int', value: 50, min: 3, max: 400 },
  ],
  timeframeScan: true,
  timeframes: ['5m', '15m', '1h'],
  instruments: ['FX:XAUUSD'],
  sensitivity: { x: 'fast', xValues: [10, 20, 30], y: 'slow', yValues: [25, 50] },
}

describe('Backtest lab: saved runs, view only', () => {
  it('lists saved runs with their headline numbers, with no form to start one', async () => {
    mockApi({
      'GET /api/v1/strategies/xau-ema-trend-15m/backtests/options': { ...options, timeframeScan: false },
      'GET /api/v1/strategies/xau-ema-trend-15m/backtests': [
        {
          backtestId: 'b1',
          status: 'done',
          progress: 1,
          createdAt: '2026-12-20T10:00:00Z',
          period: { from: '2024-01-01', to: '2024-05-29' },
          headline: { trades: 42, netReturnPct: 12.5, sharpe: 1.3, maxDrawdownPct: -6.1 },
          note: 'baseline',
          error: null,
        },
      ],
    })
    renderPage(
      <LabRunsPage />,
      '/strategies/:strategyId/backtests',
      '/strategies/xau-ema-trend-15m/backtests',
    )
    expect(await screen.findByText('baseline')).toBeInTheDocument()
    expect(screen.getByText('+12.5%')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Run backtest/ })).not.toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByText('42')).toBeInTheDocument()
    })
  })
})
