import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { mockApi, renderPage } from '../test/utils'
import { RiskPage } from './RiskPage'

const limits = {
  max_risk_per_trade_pct: 2,
  daily_loss_limit_pct: 3,
  max_trades_per_day: 4,
  max_position_oz: 100,
  drawdown_halt_pct: 25,
  max_spread_usd: 1,
  max_open_positions: 3,
  flatten_eod: false,
  news_pause: false,
  require_15m_trend: false,
  breakeven_at_1r: false,
  effective_from: null,
  updated_at: 1,
}
const overview = {
  limits,
  usage: {
    daily_loss_used_pct: 1.5,
    trades_today: 2,
    open_positions: 1,
    open_risk_pct: 1,
    position_oz: 10,
    drawdown_pct: -5,
    spread_usd: 0.3,
  },
  events: [
    {
      id: 1,
      ts: Date.UTC(2025, 0, 2, 15),
      kind: 'skip',
      rule: 'max_spread',
      severity: 'warning',
      message: 'signal skipped, spread 1.20 above 1.00',
    },
  ],
  account_status: 'running',
  paused_reason: null,
}

describe('RiskPage', () => {
  it('shows usage and events and saves edited limits', async () => {
    const calls = mockApi({
      'GET /api/risk': overview,
      'PUT /api/risk/limits': { ...limits, daily_loss_limit_pct: 2 },
    })
    renderPage(<RiskPage />)

    expect(await screen.findByText('1.5% of 3.0%')).toBeInTheDocument()
    expect(screen.getByText('signal skipped, spread 1.20 above 1.00')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Daily loss limit'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('switch', { name: 'Breakeven at 1R' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save limits' }))

    await waitFor(() => {
      expect(calls.some((c) => c.method === 'PUT')).toBe(true)
    })
    const body = calls.find((c) => c.method === 'PUT')?.body as Record<string, unknown>
    expect(body.daily_loss_limit_pct).toBe(2)
    expect(body.breakeven_at_1r).toBe(true)
    expect(await screen.findByText('Limits saved.')).toBeInTheDocument()
  })
})
