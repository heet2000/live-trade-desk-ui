import { create } from 'zustand'

import type { BacktestProgress, Candle, Changes, Point, Snapshot } from './types'

const MAX_CANDLES = 600
const MAX_SIGNALS = 20

export interface StreamHealth {
  status: 'connecting' | 'live' | 'reconnecting' | 'offline'
  codec: 'msgpack' | 'json'
  snapshotMs: number | null
  latencyMs: number | null
  latencyP95: number | null
  updatesPerSec: number
  seq: number
  gaps: number
  resyncs: number
  decodeMs: number | null
  bytesPerSec: number
}

interface LiveState {
  snap: Snapshot | null
  health: StreamHealth
  backtests: Record<string, BacktestProgress>
  setSnapshot: (s: Snapshot) => void
  apply: (c: Changes) => void
  setHealth: (h: Partial<StreamHealth>) => void
  reset: () => void
}

function appendUnique<T extends [number, ...number[]]>(list: T[], add: T[] | undefined, max: number): T[] {
  if (!add?.length) return list
  const out = list.slice()
  for (const item of add) {
    const last = out[out.length - 1]
    if (last && last[0] === item[0]) out[out.length - 1] = item
    else if (!last || item[0] > last[0]) out.push(item)
  }
  return out.length > max ? out.slice(out.length - max) : out
}

const initialHealth: StreamHealth = {
  status: 'connecting',
  codec: 'msgpack',
  snapshotMs: null,
  latencyMs: null,
  latencyP95: null,
  updatesPerSec: 0,
  seq: 0,
  gaps: 0,
  resyncs: 0,
  decodeMs: null,
  bytesPerSec: 0,
}

/** Live dashboard state: one snapshot, then deltas applied in order. Components select small slices. */
export const useLive = create<LiveState>()((set) => ({
  snap: null,
  health: initialHealth,
  backtests: {},
  setSnapshot: (s) => set({ snap: s }),
  setHealth: (h) => set((st) => ({ health: { ...st.health, ...h } })),
  reset: () => set({ snap: null, health: initialHealth }),
  apply: (c) =>
    set((st) => {
      const backtests = c.backtest ? { ...st.backtests, [c.backtest.id]: c.backtest } : st.backtests
      const s = st.snap
      if (!s) return { backtests }
      const chart = { ...s.chart }
      if (c.candles_add) chart.candles = appendUnique<Candle>(chart.candles, c.candles_add, MAX_CANDLES)
      if (c.ema9_add) chart.ema9 = appendUnique<Point>(chart.ema9, c.ema9_add, MAX_CANDLES)
      if (c.ema15_add) chart.ema15 = appendUnique<Point>(chart.ema15, c.ema15_add, MAX_CANDLES)
      if (c.forming !== undefined) chart.forming = c.forming
      if (c.markers_add) chart.markers = [...chart.markers, ...c.markers_add].slice(-200)
      if (c.levels) chart.levels = c.levels
      const signals = c.signals_add
        ? [
            ...c.signals_add.slice().reverse(),
            ...s.signals.filter((x) => !c.signals_add?.some((n) => n.id === x.id)),
          ].slice(0, MAX_SIGNALS)
        : s.signals
      let equity = s.equity_30d
      if (c.equity_add) {
        equity = equity.slice()
        for (const [d, v] of c.equity_add) {
          const last = equity[equity.length - 1]
          if (last?.[0] === d) equity[equity.length - 1] = [d, v]
          else equity.push([d, v])
        }
        equity = equity.slice(-31)
      }
      return {
        backtests,
        snap: {
          ...s,
          header: c.header ? { ...s.header, ...c.header } : s.header,
          kpis: c.kpis ? { ...s.kpis, ...c.kpis } : s.kpis,
          positions: c.positions ?? s.positions,
          closed_today: c.closed_today ?? s.closed_today,
          risk: c.risk ? { ...s.risk, ...c.risk } : s.risk,
          signals,
          equity_30d: equity,
          chart,
        },
      }
    }),
}))
