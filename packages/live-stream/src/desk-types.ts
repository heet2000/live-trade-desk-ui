/** Data of the trading desk: the BFF snapshots (REST) and the multiplexed WebSocket channels.
 * Contract: docs/architecture/05-api-contracts.md, section 6.2. Times are epoch seconds (UTC) unless the
 * field is an ISO string. */

export interface DeskBar {
  t: number
  o: number
  h: number
  l: number
  c: number
}

export interface DeskBars {
  timeframe: string
  candles: DeskBar[]
  forming: DeskBar | null
}

export interface DeskMarker {
  time: number
  kind: 'entry' | 'exit'
  side: number
  price: number
  tag: string
  positionKey: string
  reason?: string
  r?: number
}

export interface DeskPosition {
  positionKey: string
  tag: string
  side: number
  qty: number
  entry: number
  stop: number | null
  target: number | null
  mtm: number
  r: number
  openedAt: string
}

export interface DeskLevel {
  positionKey: string
  tag: string
  side: number
  entry: number
  stop: number | null
  target: number | null
}

export interface DeskOrder {
  orderId: string
  tag: string
  side: number
  level: number
  qty: number
}

export interface DeskSignal {
  strategyId: string
  time: number
  tag: string
  side: number
  price: number
  status: string
  reason: string
}

export interface DeskPnl {
  status?: string
  inTrade?: boolean
  lastPrice?: number | null
  realized?: number
  mtm?: number
  dayPnl?: number
  costs?: number
  riskUsedPct?: number
  currency?: string
}

export interface DeploymentView {
  deploymentId: string
  strategyId: string
  strategyVersion: number
  instrumentId: string
  mode: string
  capital: number
  currency: string
  status: string
  statusReason: string
  balance: number
  simTime: string | null
}

export interface JournalEntryView {
  tradeId: number
  deploymentId: string
  strategyId: string
  strategyVersion: number
  mode: string
  instrumentId: string
  tag: string
  side: number
  qty: number
  entryAt: string
  entryPrice: number
  exitAt: string
  exitPrice: number
  exitReason: string
  rawExitReason: string
  rMultiple: number
  maeR: number
  mfeR: number
  slippage: number
  costs: number
  pnl: number
  signal: string
}

export interface StrategyTabSnapshot {
  strategy: {
    strategyId: string
    name: string
    state: string
    version: number
    timeframe: string
    liveTimeframes: string[]
  }
  deployment: DeploymentView
  instrument: {
    instrumentId: string
    symbol: string
    name: string
    currency: string
    tickSize: number
    calendarId: string
  }
  bars: DeskBars
  markers: DeskMarker[]
  positions: DeskPosition[]
  levels: DeskLevel[]
  pnl: DeskPnl
  orders: DeskOrder[]
  signals: DeskSignal[]
  today: JournalEntryView[]
  asOf: string
}

/** A frame from `/api/v1/ws`. */
export type DeskFrame =
  | { ch: string; seq: number; type: 'snapshot' | 'delta'; at: number; data: unknown }
  | { ch: string | null; type: 'error'; at: number; data: { code: string; message: string } }
  | { type: 'pong'; t: number; at: number }
  | { type: 'hb'; at: number }
