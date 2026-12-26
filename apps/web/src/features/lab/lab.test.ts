import { describe, expect, it } from 'vitest'

import { kpiValues, monthlyTable } from './lab'

describe('lab helpers', () => {
  it('builds the monthly table with a compounded year column', () => {
    const rows = monthlyTable({ '2024-02': 10, '2024-01': -5, '2023-12': 1 })
    expect(rows.map((r) => r.year)).toEqual(['2023', '2024'])
    expect(rows[1]?.months.slice(0, 3)).toEqual([-5, 10, null])
    expect(rows[1]?.total).toBeCloseTo(4.5)
  })

  it('formats the 12 headline numbers like the PDF report', () => {
    const k = Object.fromEntries(
      kpiValues({
        net_return_pct: 440.872,
        cagr_pct: 13.938,
        sharpe: 1.065375,
        max_drawdown_pct: -23.71,
        trades: 2279,
        profit_factor: 1.3752,
        expectancy_r: 0.066374,
        end_value: 54087.204,
        win_rate_pct: 46.86,
      }).map(([label, value]) => [label, value]),
    )
    expect(k).toMatchObject({
      'Net return': '+440.9%',
      CAGR: '+13.9%',
      Sharpe: '1.07',
      'Max drawdown': '−23.7%',
      Trades: '2,279',
      'Profit factor': '1.38',
      Expectancy: '+0.1R',
      'End balance': '54,087.20',
      'Win rate': '46.9%',
      Sortino: '–',
    })
  })
})
