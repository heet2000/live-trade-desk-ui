import { create } from 'zustand'

import type { LiveSnapshot, LiveTick, LiveTicksFrame } from './live-types'

export interface DeskStats {
  gaps: number
  resyncs: number
  frames: number
  errors: number
  latencyMs: number | null
  latencyP95: number | null
}

export interface DeskData {
  /** Live paper trades (channel live:summary): every open trade by instrument. */
  live: LiveSnapshot | null
  /** Date.now() when the last live:summary frame (or the first REST answer) arrived. */
  liveAt: number
  /** Every price update, by instrument (channels ticks:<instrumentId>). */
  ticks: Record<string, LiveTicks>
  /** Date.now() when the socket last said anything: a frame, a heartbeat or an answer to a ping.
   * The backend sends live:summary only when something changed, so a quiet page is not a dead one. */
  heardAt: number
}

export interface LiveTicks {
  instrumentId: string
  /** The newest update, also when only the bid or the ask changed. */
  last: LiveTick
  /** The last trades, oldest first, at most KEEP_TICKS. */
  trades: LiveTick[]
}

export type DeskStatus = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'offline'

interface DeskState extends DeskData {
  status: DeskStatus
  stats: DeskStats
  /** Apply decoded frames in one batch (one store update, one render). */
  applyFrames: (frames: { ch: string; type: 'snapshot' | 'delta'; data: unknown }[]) => void
  /** First paint of Live paper trades from GET /api/v1/live, before the channel's snapshot arrives. */
  seedLive: (live: LiveSnapshot) => void
  /** The socket said something. */
  heard: () => void
  setStatus: (s: DeskStatus) => void
  setStats: (s: Partial<DeskStats>) => void
  reset: () => void
}

const EMPTY: DeskData = { live: null, liveAt: 0, ticks: {}, heardAt: 0 }
const NO_STATS: DeskStats = { gaps: 0, resyncs: 0, frames: 0, errors: 0, latencyMs: null, latencyP95: null }

/** Every open trade by instrument (whole value in each frame, at most 4 a second). */
export const LIVE_CHANNEL = 'live:summary'

/** Every tick, the moment the backend gets it; a frame can hold several, none is left out. */
const TICKS = 'ticks:'
export const ticksChannel = (instrumentId: string) => `${TICKS}${instrumentId}`
export const KEEP_TICKS = 200

/** An index has no trades of its own (no volume): each new value counts. */
const isTrade = (t: LiveTick) => t.qty > 0 || t.volume === null

/** The ticks after one more frame. Snapshots repeat ticks this page has: `id` tells which ones. */
export function addTicks(old: LiveTicks | undefined, frame: LiveTicksFrame): LiveTicks | undefined {
  const known = new Set(old?.trades.map((t) => t.id))
  const trades = [...(old?.trades ?? []), ...frame.ticks.filter((t) => isTrade(t) && !known.has(t.id))]
    .sort((a, b) => a.id - b.id)
    .slice(-KEEP_TICKS)
  const last = frame.ticks.reduce<LiveTick | null>((a, t) => (a && a.id >= t.id ? a : t), old?.last ?? null)
  return last ? { instrumentId: frame.instrumentId, last, trades } : old
}

/** Pure reducer: the store after one frame. A frame of another channel changes nothing. */
export function reduceFrame(state: DeskData, ch: string, data: unknown, now = Date.now()): DeskData {
  if (ch.startsWith(TICKS)) {
    const id = ch.slice(TICKS.length)
    const next = addTicks(state.ticks[id], data as LiveTicksFrame)
    return next ? { ...state, ticks: { ...state.ticks, [id]: next } } : state
  }
  if (ch !== LIVE_CHANNEL) return state
  return { ...state, live: data as LiveSnapshot, liveAt: now }
}

export const useDesk = create<DeskState>()((set) => ({
  ...EMPTY,
  status: 'idle',
  stats: NO_STATS,
  applyFrames: (frames) => {
    set((s) => {
      let data: DeskData = s
      for (const f of frames) data = reduceFrame(data, f.ch, f.data)
      return { ...data, stats: { ...s.stats, frames: s.stats.frames + frames.length } }
    })
  },
  seedLive: (live) => {
    set((s) => (s.live ? {} : { live, liveAt: Date.now() }))
  },
  heard: () => {
    set({ heardAt: Date.now() })
  },
  setStatus: (status) => {
    set({ status })
  },
  setStats: (stats) => {
    set((s) => ({ stats: { ...s.stats, ...stats } }))
  },
  reset: () => {
    set({ ...EMPTY, status: 'idle', stats: NO_STATS })
  },
}))
