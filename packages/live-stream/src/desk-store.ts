import { create } from 'zustand'

import type {
  DeskBar,
  DeskBars,
  DeskLevel,
  DeskMarker,
  DeskOrder,
  DeskPnl,
  DeskPosition,
  DeskSignal,
  StrategyTabSnapshot,
} from './desk-types'
import type { LiveSnapshot } from './live-types'

const MAX_CANDLES = 2000
const MAX_MARKERS = 500
const MAX_SIGNALS = 100

export interface BarsState {
  candles: DeskBar[]
  forming: DeskBar | null
  /** Bumped on every change; `snap` only when the whole series was replaced (setData on the chart). */
  rev: number
  snap: number
}

export interface DeskStats {
  gaps: number
  resyncs: number
  frames: number
  errors: number
  latencyMs: number | null
  latencyP95: number | null
}

export interface DeskData {
  /** Live Trades (channel live:summary): every open trade by instrument. */
  live: LiveSnapshot | null
  /** Date.now() when the last live:summary frame arrived (stale prices after 5 s without one). */
  liveAt: number
  pnl: Record<string, DeskPnl>
  positions: Record<string, DeskPosition[]>
  levels: Record<string, DeskLevel[]>
  orders: Record<string, DeskOrder[]>
  signals: Record<string, DeskSignal[]>
  trades: Record<string, DeskMarker[]>
  /** key: `${strategyId}:${timeframe}` */
  bars: Record<string, BarsState>
}

export type DeskStatus = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'offline'

interface DeskState extends DeskData {
  status: DeskStatus
  stats: DeskStats
  /** Apply decoded frames in one batch (one store update, one render). */
  applyFrames: (frames: { ch: string; type: 'snapshot' | 'delta'; data: unknown }[]) => void
  /** First paint of a strategy tab from the REST snapshot, before the channels' snapshots arrive. */
  seedTab: (tab: StrategyTabSnapshot) => void
  /** First paint of Live Trades from GET /api/v1/live, before the channel's snapshot arrives. */
  seedLive: (live: LiveSnapshot) => void
  setStatus: (s: DeskStatus) => void
  setStats: (s: Partial<DeskStats>) => void
  reset: () => void
}

const EMPTY: DeskData = {
  live: null,
  liveAt: 0,
  pnl: {},
  positions: {},
  levels: {},
  orders: {},
  signals: {},
  trades: {},
  bars: {},
}

/** Every open trade by instrument (whole value in each frame, at most 4 a second). */
export const LIVE_CHANNEL = 'live:summary'

export const barsKey = (strategyId: string, timeframe: string) => `${strategyId}:${timeframe}`

/** Parse a channel name: [strategyId | null, kind, timeframe?]. */
export function parseChannel(ch: string): [string | null, string, string?] | null {
  if (ch === LIVE_CHANNEL) return [null, 'live']
  const m =
    /^strategy:([a-z0-9][a-z0-9-]{0,63}):(pnl|positions|levels|orders|signals|trades|bars:(5m|15m|1h|4h))$/.exec(
      ch,
    )
  if (!m) return null
  const [, sid = '', kind = '', tf] = m
  return kind.startsWith('bars:') ? [sid, 'bars', tf] : [sid, kind]
}

/** Add closed candles (newer than the last, or replacing the last) and set the forming one. */
export function foldBars(prev: BarsState | undefined, closed: DeskBar[], forming: DeskBar | null): BarsState {
  const candles = prev ? prev.candles.slice() : []
  for (const c of closed) {
    const last = candles[candles.length - 1]
    if (last && c.t < last.t) continue // an older candle: the chart only appends or updates the last one
    if (last?.t === c.t) candles[candles.length - 1] = c
    else candles.push(c)
  }
  const lastT = candles[candles.length - 1]?.t ?? -Infinity
  return {
    candles: candles.length > MAX_CANDLES ? candles.slice(candles.length - MAX_CANDLES) : candles,
    forming: forming && forming.t > lastT ? forming : null,
    rev: (prev?.rev ?? 0) + 1,
    snap: prev?.snap ?? 0,
  }
}

function replaceBars(prev: BarsState | undefined, b: DeskBars): BarsState {
  const lastT = b.candles[b.candles.length - 1]?.t ?? -Infinity
  return {
    candles: b.candles.slice(-MAX_CANDLES),
    forming: b.forming && b.forming.t > lastT ? b.forming : null,
    rev: (prev?.rev ?? 0) + 1,
    snap: (prev?.snap ?? 0) + 1,
  }
}

const markerKey = (m: DeskMarker) => `${m.positionKey}:${m.kind}`

export function addMarkers(list: DeskMarker[], add: DeskMarker[]): DeskMarker[] {
  const seen = new Set(list.map(markerKey))
  const out = list.slice()
  for (const m of add) {
    if (seen.has(markerKey(m))) continue
    seen.add(markerKey(m))
    out.push(m)
  }
  out.sort((a, b) => a.time - b.time || (a.kind === 'entry' ? -1 : 1))
  return out.length > MAX_MARKERS ? out.slice(out.length - MAX_MARKERS) : out
}

const signalKey = (s: DeskSignal) => `${String(s.time)}:${s.tag}:${s.status}`

function addSignals(list: DeskSignal[], add: DeskSignal[]): DeskSignal[] {
  const seen = new Set(list.map(signalKey))
  const out = list.concat(add.filter((s) => !seen.has(signalKey(s))))
  return out.length > MAX_SIGNALS ? out.slice(out.length - MAX_SIGNALS) : out
}

/** Pure reducer: the store after one frame. Unchanged slices keep their identity (narrow re-renders). */
export function reduceFrame(
  state: DeskData,
  ch: string,
  type: 'snapshot' | 'delta',
  data: unknown,
): DeskData {
  const parsed = parseChannel(ch)
  if (!parsed) return state
  const [sid, kind, tf] = parsed
  if (sid === null) return { ...state, live: data as LiveSnapshot, liveAt: Date.now() }
  switch (kind) {
    case 'pnl':
      return { ...state, pnl: { ...state.pnl, [sid]: data as DeskPnl } }
    case 'positions':
      return { ...state, positions: { ...state.positions, [sid]: data as DeskPosition[] } }
    case 'levels':
      return { ...state, levels: { ...state.levels, [sid]: data as DeskLevel[] } }
    case 'orders':
      return { ...state, orders: { ...state.orders, [sid]: data as DeskOrder[] } }
    case 'signals': {
      const list = type === 'snapshot' ? [] : (state.signals[sid] ?? [])
      return { ...state, signals: { ...state.signals, [sid]: addSignals(list, data as DeskSignal[]) } }
    }
    case 'trades': {
      const list = type === 'snapshot' ? [] : (state.trades[sid] ?? [])
      return { ...state, trades: { ...state.trades, [sid]: addMarkers(list, data as DeskMarker[]) } }
    }
    case 'bars': {
      const key = barsKey(sid, tf ?? '5m')
      const prev = state.bars[key]
      const next =
        type === 'snapshot'
          ? replaceBars(prev, data as DeskBars)
          : foldBars(
              prev,
              (data as { closed: DeskBar[] }).closed,
              (data as { forming: DeskBar | null }).forming,
            )
      return { ...state, bars: { ...state.bars, [key]: next } }
    }
    default:
      return state
  }
}

export const useDesk = create<DeskState>()((set) => ({
  ...EMPTY,
  status: 'idle',
  stats: { gaps: 0, resyncs: 0, frames: 0, errors: 0, latencyMs: null, latencyP95: null },
  applyFrames: (frames) => {
    set((s) => {
      let data: DeskData = s
      for (const f of frames) data = reduceFrame(data, f.ch, f.type, f.data)
      return { ...data, stats: { ...s.stats, frames: s.stats.frames + frames.length } }
    })
  },
  seedTab: (tab) => {
    set((s) => {
      const sid = tab.strategy.strategyId
      const key = barsKey(sid, tab.strategy.timeframe)
      return {
        bars: { ...s.bars, [key]: replaceBars(s.bars[key], tab.bars) },
        trades: { ...s.trades, [sid]: addMarkers([], tab.markers) },
        positions: { ...s.positions, [sid]: tab.positions },
        levels: { ...s.levels, [sid]: tab.levels },
        pnl: { ...s.pnl, [sid]: tab.pnl },
        orders: { ...s.orders, [sid]: tab.orders },
        signals: { ...s.signals, [sid]: tab.signals },
      }
    })
  },
  seedLive: (live) => {
    set((s) => (s.live ? {} : { live, liveAt: Date.now() }))
  },
  setStatus: (status) => {
    set({ status })
  },
  setStats: (stats) => {
    set((s) => ({ stats: { ...s.stats, ...stats } }))
  },
  reset: () => {
    set({
      ...EMPTY,
      status: 'idle',
      stats: { gaps: 0, resyncs: 0, frames: 0, errors: 0, latencyMs: null, latencyP95: null },
    })
  },
}))
