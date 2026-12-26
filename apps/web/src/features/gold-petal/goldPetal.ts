import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { api, type Schemas } from '@desk/api-client'

// Gold Petal paper trading (gold-petal-plan-b@1: HAB + MRB + Trend Trade). Paper only: nothing here can place an
// order.

export type GoldPetalTrade = Schemas['GoldPetalTradeOut']
export type GoldPetalEvent = Schemas['GoldPetalEventOut']
export type GoldPetalPerformance = Schemas['GoldPetalPerformance']
export type GoldPetalStrategyResult = Schemas['GoldPetalStrategyResult']
export type GoldPetalStrategy = 'HAB' | 'MRB' | 'TREND'

export type FeedState =
  | 'offline'
  | 'starting'
  | 'disabled'
  | 'login_needed'
  | 'loading_history'
  | 'live'
  | 'stale'
  | 'market_closed'
  | 'error'

export interface GoldPetalPosition {
  id: string
  strategy: GoldPetalStrategy
  checkpoint: string // HAB: "10:30"; MRB: "MRB"; Trend Trade: "Trend"
  side: 'BUY' | 'SELL'
  grams: number
  contract: string
  entryPrice: number
  openedAt: string // IST wall-clock, no offset
  oneR: number
  atr: number
  stop: number
  firstStop: number
  stopKind: string
  bestPrice: number
  bestR: number
  target: number | null // MRB only (3 x ATR20)
  trailStep: number | null // HAB: the 0.5 R step reached; null below +3R (and for MRB and Trend)
  lockedR: number | null
  daysHeld: number
  maxDays: number | null // HAB and MRB: 7; Trend Trade: none (it exits on the 20-day average)
  entryCost: number
  margin: number
  price: number | null
  openPnl: number | null
  openR: number | null
  pnlIfClosed: number | null
  distanceToStop: number | null
  distanceToTarget: number | null
  stopTouched: boolean
}

export interface GoldPetalCheckpoint {
  time: string // IST
  price: number | null
  buyLevel: number | null
  sellLevel: number | null
  zone: 'BUY' | 'SELL' | 'NONE'
  valid: boolean
  pending: 'BUY' | 'SELL' | null
  openTrade: string | null
  tradedToday: boolean
}

/** MRB: today's 09:00–09:30 range, its two levels and what MRB is doing. */
export interface GoldPetalMorningRange {
  rangeStart: string
  rangeEnd: string
  lastEntry: string
  rangeHigh: number | null
  rangeLow: number | null
  rangeCandles: number
  buyLevel: number | null
  sellLevel: number | null
  oneR: number | null
  done: boolean
  state: string
}

/** Trend Trade: the last close that counts against the 20-day average, and what it did today. */
export interface GoldPetalTrend {
  lastClose: number | null
  average20: number | null
  signal: boolean
  blocked: boolean // after an SL: waits for a close at or below the average
  openTrade: string | null
  stop: number | null
  state: string
}

export interface GoldPetalSnapshot {
  paper: true
  generatedAt: string
  strategyId?: string
  strategyVersion?: number
  status: {
    state: FeedState
    message: string
    marketOpen: boolean
    paused: boolean
    lastTickAt?: string | null
    tickAgeSeconds?: number | null
    lastCandleAt?: string | null
    warnings: string[]
  }
  instrument?: {
    name: string
    contract: string
    expiry: string | null
    session: string
    price: number | null
    priceIsLive: boolean
  }
  today: {
    day: string
    atr: number | null // ATR14 (HAB)
    atr20: number | null // ATR20 (MRB and Trend Trade)
    oneR: number | null // HAB 1R = 1 x ATR14
    daysLeft: number
    canTrade: boolean // false in the last 5 trading days of the contract
    firstCandle: string | null
    close: string // the session's close (23:55, or 23:30 in US summer time)
    lastSignalClose: string
    checkpoints: GoldPetalCheckpoint[]
    mrb: GoldPetalMorningRange
    trend: GoldPetalTrend
  } | null
  account: {
    startedOn: string | null
    capital: number
    cash: number
    realizedPnl: number
    todayRealizedPnl: number
    openPnl: number
    equity: number
    marginUsed: number
    marginLimit: number
    openTrades: number
  } | null
  positions: GoldPetalPosition[]
}

const BASE = '/api/v1/gold-petal'

export const goldPetalKeys = {
  all: ['gold-petal'] as const,
  snapshot: () => [...goldPetalKeys.all, 'snapshot'] as const,
  trades: () => [...goldPetalKeys.all, 'trades'] as const,
  events: (kind: string) => [...goldPetalKeys.all, 'events', kind] as const,
  performance: () => [...goldPetalKeys.all, 'performance'] as const,
}

export function goldPetalSnapshotOptions() {
  return queryOptions({
    queryKey: goldPetalKeys.snapshot(),
    queryFn: () => api<GoldPetalSnapshot>(`${BASE}/snapshot`),
    // the WebSocket pushes a new one every second; this poll only covers a dropped socket
    refetchInterval: 5_000,
  })
}

export function goldPetalTradesOptions() {
  return queryOptions({
    queryKey: goldPetalKeys.trades(),
    queryFn: () => api<GoldPetalTrade[]>(`${BASE}/trades?limit=500`),
    refetchInterval: 30_000,
  })
}

export function goldPetalEventsOptions(kind = '') {
  return queryOptions({
    queryKey: goldPetalKeys.events(kind),
    queryFn: () => api<GoldPetalEvent[]>(`${BASE}/events?limit=200${kind ? `&kind=${kind}` : ''}`),
    refetchInterval: 15_000,
  })
}

export function goldPetalPerformanceOptions() {
  return queryOptions({
    queryKey: goldPetalKeys.performance(),
    queryFn: () => api<GoldPetalPerformance>(`${BASE}/performance`),
    refetchInterval: 60_000,
  })
}

export type SocketState = 'connecting' | 'open' | 'closed'

/**
 * The engine's snapshot, once a second, from `WS /api/v1/gold-petal/live`, written into the snapshot
 * query so every component reads one source. Reconnects with back-off; the query's poll covers the gap.
 */
export function useGoldPetalLive(): { snapshot: GoldPetalSnapshot | undefined; socket: SocketState } {
  const qc = useQueryClient()
  const snapshot = useQuery(goldPetalSnapshotOptions())
  const [socket, setSocket] = useState<SocketState>('connecting')

  useEffect(() => {
    let ws: WebSocket | null = null
    let retry = 0
    let timer: number | undefined
    let closed = false
    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws'
      ws = new WebSocket(`${proto}://${location.host}${BASE}/live`)
      setSocket('connecting')
      ws.onopen = () => {
        retry = 0
        setSocket('open')
      }
      ws.onmessage = (e: MessageEvent<string>) => {
        try {
          qc.setQueryData(goldPetalSnapshotOptions().queryKey, JSON.parse(e.data) as GoldPetalSnapshot)
        } catch {
          // a frame that is not JSON is ignored; the next one comes within a second
        }
      }
      ws.onclose = () => {
        setSocket('closed')
        if (closed) return
        timer = window.setTimeout(connect, Math.min(10_000, 500 * 2 ** retry++))
      }
    }
    connect()
    return () => {
      closed = true
      window.clearTimeout(timer)
      ws?.close()
    }
  }, [qc])

  return { snapshot: snapshot.data, socket }
}

// ------------------------------------------------------------------ formatting (rupees, IST)

const inrFormat = new Map<string, Intl.NumberFormat>()

/** Rupees in Indian grouping: ₹1,00,000.00; `signed` adds + for gains. */
export function inr(v: number | null | undefined, signed = false, digits = 2): string {
  if (v == null) return '–'
  const key = `${String(signed)}-${String(digits)}`
  let f = inrFormat.get(key)
  if (!f) {
    f = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      signDisplay: signed ? 'exceptZero' : 'auto',
    })
    inrFormat.set(key, f)
  }
  return f.format(v).replace('-', '−')
}

/** An IST wall-clock time from the engine ("2026-12-23T10:05:00") as epoch ms. */
export function istMs(wallClock: string): number {
  return Date.parse(`${wallClock}+05:30`)
}

/** "HAB 10:30", "MRB" or "Trend": which part of the plan a trade belongs to. */
export function ruleName(t: { strategy: string; checkpoint: string }): string {
  if (t.strategy === 'MRB') return 'MRB'
  if (t.strategy === 'TREND') return 'Trend'
  return `HAB ${t.checkpoint}`
}

export const STATE_LABEL: Record<FeedState, string> = {
  offline: 'Engine offline',
  starting: 'Starting',
  disabled: 'Turned off',
  login_needed: 'FYERS login needed',
  loading_history: 'Loading history',
  live: 'Live',
  stale: 'Price feed stale',
  market_closed: 'Market closed',
  error: 'Error',
}

/** Exit reasons as the engine writes them. */
export const EXIT_REASON_LABEL: Record<string, string> = {
  SL: 'Stop loss',
  'Trailing SL': 'Trailing stop',
  Target: 'Target (3 × ATR20)',
  'Contract end': 'Contract end',
  '7-day exit': '7-day limit',
  'Below average': 'Close below 20-day average',
}
