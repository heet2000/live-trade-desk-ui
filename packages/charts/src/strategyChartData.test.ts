import { describe, expect, it } from 'vitest'

import type { DeskMarker } from '@desk/live-stream'
import { markerTime, toLines, toMarkers } from './strategyChartData'

const m = (over: Partial<DeskMarker>): DeskMarker => ({
  time: 0,
  kind: 'entry',
  side: 1,
  price: 1,
  tag: 'EMA-TREND',
  positionKey: 'p',
  ...over,
})

describe('strategy chart helpers', () => {
  it('puts a marker on the candle that holds its time', () => {
    expect(markerTime(1_704_196_800 + 600, '15m')).toBe(1_704_196_800)
    expect(markerTime(1_704_196_800 + 600, '5m')).toBe(1_704_196_800 + 600)
    expect(markerTime(1_704_196_800 + 3000, '1h')).toBe(1_704_196_800)
  })

  it('draws entries as arrows and exits with their R, only on candles the chart has', () => {
    const t = 1_704_196_800
    const out = toMarkers(
      [
        m({ time: t + 2000, kind: 'exit', r: -1, reason: 'stop' }),
        m({ time: t + 300, side: -1 }),
        m({ time: t + 99_000 }), // not on the chart
      ],
      '15m',
      new Set([t, t + 1800]),
    )
    expect(out.map((x) => [x.time, x.shape, x.text])).toEqual([
      [t, 'arrowDown', 'EMA-TREND'],
      [t + 1800, 'circle', '-1.0R'],
    ])
    expect(out[0]?.position).toBe('aboveBar')
  })

  it('draws an entry, stop and target line per open position, and a line per working order', () => {
    const lines = toLines(
      [
        { positionKey: 'p', tag: 'A-NY', side: 1, entry: 2000, stop: 1990, target: 2020 },
        { positionKey: 'q', tag: 'B-TREND', side: -1, entry: 2010, stop: null, target: null },
      ],
      [{ orderId: 'o', tag: 'A-NY', side: -1, level: 1980, qty: 1 }],
    )
    expect(lines.map((l) => [l.kind, l.price, l.title])).toEqual([
      ['entry', 2000, 'Long A-NY'],
      ['stop', 1990, 'SL'],
      ['target', 2020, 'TP'],
      ['entry', 2010, 'Short B-TREND'],
      ['order', 1980, 'A-NY sell'],
    ])
  })
})
