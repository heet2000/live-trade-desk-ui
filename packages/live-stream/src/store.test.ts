import { beforeEach, describe, expect, it } from 'vitest'

import { useLive } from './store'
import { snapshot } from './testing'

describe('live store', () => {
  beforeEach(() => {
    useLive.getState().reset()
    useLive.getState().setSnapshot(snapshot())
  })

  it('merges header and KPI deltas without touching other slices', () => {
    const before = useLive.getState().snap
    useLive.getState().apply({ header: { last_price: 2610 }, kpis: { equity: 100_500 } })
    const after = useLive.getState().snap
    expect(after?.header.last_price).toBe(2610)
    expect(after?.header.symbol).toBe('XAU/USD')
    expect(after?.kpis.equity).toBe(100_500)
    expect(after?.positions).toBe(before?.positions) // same reference: positions panel does not re-render
  })

  it('appends closed candles once and replaces a candle with the same time', () => {
    useLive.getState().apply({
      candles_add: [
        [400, 1.5, 2.1, 1, 1.9],
        [700, 1.9, 2, 1.8, 1.95],
      ],
    })
    const candles = useLive.getState().snap?.chart.candles ?? []
    expect(candles.map((c) => c[0])).toEqual([100, 400, 700])
    expect(candles[1]?.[4]).toBe(1.9)
  })

  it('puts new signals first and updates the 30-day equity for the same day', () => {
    useLive.getState().apply({
      signals_add: [
        { id: 's1', time_ms: 1, tag: 'A-NY', side: 1, price: 2601, reason: 'r', status: 'pending' },
      ],
      equity_add: [
        ['2025-01-01', 100_200],
        ['2025-01-02', 100_300],
      ],
    })
    const s = useLive.getState().snap
    expect(s?.signals[0]?.id).toBe('s1')
    expect(s?.equity_30d).toEqual([
      ['2025-01-01', 100_200],
      ['2025-01-02', 100_300],
    ])
  })

  it('keeps backtest progress even before a snapshot exists', () => {
    useLive.getState().reset()
    useLive.getState().apply({ backtest: { id: 'b1', status: 'running', progress: 0.4, message: 'grid' } })
    expect(useLive.getState().backtests.b1?.progress).toBe(0.4)
  })
})
