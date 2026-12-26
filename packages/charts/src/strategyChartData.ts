import type { SeriesMarker, Time, UTCTimestamp } from 'lightweight-charts'

import type { DeskLevel, DeskMarker, DeskOrder } from '@desk/live-stream'
import { cssVar } from './chartTheme'

const STEP: Record<string, number> = { '5m': 300, '15m': 900, '1h': 3600, '4h': 14400 }

/** A marker sits on the candle that holds its time, in the chart's timeframe. */
export function markerTime(time: number, timeframe: string): number {
  const step = STEP[timeframe] ?? 300
  return time - (time % step)
}

export function toMarkers(marks: DeskMarker[], timeframe: string, times: Set<number>): SeriesMarker<Time>[] {
  const out: SeriesMarker<Time>[] = []
  for (const m of marks) {
    const t = markerTime(m.time, timeframe)
    if (!times.has(t)) continue
    const entry = m.kind === 'entry'
    const long = m.side > 0
    out.push({
      time: t as UTCTimestamp,
      position: entry ? (long ? 'belowBar' : 'aboveBar') : long ? 'aboveBar' : 'belowBar',
      color: entry ? (long ? cssVar('--pos') : cssVar('--neg')) : cssVar('--muted'),
      shape: entry ? (long ? 'arrowUp' : 'arrowDown') : 'circle',
      text: entry
        ? m.tag
        : m.r === undefined
          ? (m.reason ?? 'exit')
          : `${m.r >= 0 ? '+' : ''}${m.r.toFixed(1)}R`,
    })
  }
  return out.sort((a, b) => (a.time as number) - (b.time as number))
}

export interface ChartLine {
  price: number
  kind: 'entry' | 'stop' | 'target' | 'order'
  title: string
}

/** A line per open position's entry, stop and target, and one per working (resting) order. */
export function toLines(levels: DeskLevel[], orders: DeskOrder[] = []): ChartLine[] {
  const out: ChartLine[] = []
  for (const l of levels) {
    out.push({ price: l.entry, kind: 'entry', title: `${l.side > 0 ? 'Long' : 'Short'} ${l.tag}` })
    if (l.stop != null) out.push({ price: l.stop, kind: 'stop', title: 'SL' })
    if (l.target != null) out.push({ price: l.target, kind: 'target', title: 'TP' })
  }
  for (const o of orders)
    out.push({ price: o.level, kind: 'order', title: `${o.tag} ${o.side > 0 ? 'buy' : 'sell'}` })
  return out
}
