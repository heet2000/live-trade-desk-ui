/** Live Trades: every open paper trade of every strategy, by instrument, in rupees.
 *
 * Contract: docs/api/backend-contract.md (and its PDF), sections 3 and 4. The backend does not serve it
 * yet; when it does, `make gen-types` adds the same models to the OpenAPI types and these can point there.
 * Times are UTC ISO-8601 strings. Money is in rupees (INR). Prices are in the instrument's own currency. */

/** Which paper engine holds a trade. Only the backend uses this to route an action; the UI shows it nowhere. */
export type LiveEngine = 'runtime' | 'gold-petal' | 'xau-replay'

export type LiveSide = 'buy' | 'sell'

export type LiveTradeStatus = 'open' | 'closing' | 'close_failed'

export type LiveExitReason = 'target' | 'stop' | 'trailing_stop' | 'manual' | 'kill_switch' | 'time' | 'other'

export interface LiveHistoryItem {
  at: string
  kind: 'opened' | 'stop_moved' | 'target_set' | 'partly_closed'
  /** The fill price (opened, partly_closed) or the new level (stop_moved, target_set; null = trailing). */
  price: number | null
  /** Units bought or sold (opened, partly_closed); null otherwise. */
  qty: number | null
}

export interface LiveTrade {
  /** Opaque, URL-safe id across all engines, e.g. "gp-1842". Stable for the life of the trade. */
  tradeKey: string
  engine: LiveEngine
  strategyId: string
  /** Short label shown in rows and filter chips, e.g. "HAB", "ORB 15m", "Module A". */
  strategyName: string
  side: LiveSide
  /** Units still open, in the instrument's unit (g, lot, oz). */
  qty: number
  /** Units at entry (bigger than qty after a part close). */
  qtyOpened: number
  entry: number
  stop: number
  /** null: the trade exits on a trailing stop only. */
  target: number | null
  /** Price distance from entry to the first stop, for R multiples (> 0). */
  initialRisk: number
  openedAt: string
  status: LiveTradeStatus
  /** Why the last close failed (status close_failed), in plain words. */
  statusMessage: string | null
  /** Oldest first, starting with "opened". */
  history: LiveHistoryItem[]
  /** What this engine lets the user do with the trade now. */
  can: { close: boolean; closePart: boolean; editLevels: boolean }
}

export interface LiveClosedTrade {
  tradeKey: string
  strategyName: string
  side: LiveSide
  qty: number
  closedAt: string
  reason: LiveExitReason
  /** Rupees booked by this exit, after costs. */
  pnl: number
}

export interface LiveInstrument {
  /** URL-safe id, e.g. "MCX-GOLDPETAL". */
  instrumentId: string
  /** Tab name, e.g. "Gold Petal". */
  name: string
  /** e.g. "Gold Petal Jan, MCX" or "XAU/USD spot, P&L in ₹". */
  description: string
  /** "MCX", "NSE", "BSE", "Spot". */
  exchange: string
  /** "g", "lot", "oz". */
  unit: string
  priceDecimals: number
  tickSize: number
  /** Rupees per 1.0 move of the price per 1 unit of qty (lot size and currency rate included). */
  pointValue: number
  last: number
  /** Price change since the previous session's close. */
  changeToday: number
  lastPriceAt: string | null
  /** Rupees booked today in this instrument, after costs. */
  bookedToday: number
  trades: LiveTrade[]
  /** Newest first. */
  closedToday: LiveClosedTrade[]
}

export interface LiveSnapshot {
  asOf: string
  currency: 'INR'
  /** 'stale': the backend has had no price for 5 s while a market is open. */
  feed: { status: 'live' | 'stale'; lastTickAt: string | null }
  /** Strategies in paper trading, for the "waiting for a signal" message. */
  strategiesRunning: number
  /** Instruments with an open trade, a trade closed today, or a running strategy. */
  instruments: LiveInstrument[]
}
