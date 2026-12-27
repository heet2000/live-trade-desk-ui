import { create } from 'zustand'

import type { LiveSnapshot } from './live-types'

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
  /** Date.now() when the socket last said anything: a frame, a heartbeat or an answer to a ping.
   * The backend sends live:summary only when something changed, so a quiet page is not a dead one. */
  heardAt: number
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

const EMPTY: DeskData = { live: null, liveAt: 0, heardAt: 0 }
const NO_STATS: DeskStats = { gaps: 0, resyncs: 0, frames: 0, errors: 0, latencyMs: null, latencyP95: null }

/** Every open trade by instrument (whole value in each frame, at most 4 a second). */
export const LIVE_CHANNEL = 'live:summary'

/** Pure reducer: the store after one frame. A frame of another channel changes nothing. */
export function reduceFrame(state: DeskData, ch: string, data: unknown, now = Date.now()): DeskData {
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
