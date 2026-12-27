/** Live Trades: every open paper trade of every strategy, by instrument, in rupees.
 *
 * The shapes come from the backend's OpenAPI schema (`make gen-types`); this file only gives them short names.
 * Times are UTC ISO-8601 strings. Money is in rupees (INR). Prices are in the instrument's own currency. */
import type { components } from '@desk/api-client'

type Schemas = components['schemas']

export type LiveSnapshot = Schemas['LiveSnapshot']
export type LiveInstrument = Schemas['LiveInstrument']
export type LiveTrade = Schemas['LiveTrade']
export type LiveClosedTrade = Schemas['LiveClosedTrade']
export type LivePrices = Schemas['LivePrices']

/** One update from the exchange (channels ticks:<instrumentId>, docs/api/backend-contract.md section 4). WebSocket
 * messages are not in the OpenAPI schema, so this shape is written here. */
export interface LiveTick {
  /** Only goes up. */
  id: number
  /** When it reached the desk, milliseconds since 1970 (UTC). */
  at: number
  /** The exchange's time of the last trade, epoch seconds: which candle it belongs to. */
  time: number
  price: number
  /** Units traded since the update before; 0 when only the bid or the ask changed. */
  qty: number
  /** Units traded today. */
  volume: number | null
  bid: number | null
  ask: number | null
}

export interface LiveTicksFrame {
  instrumentId: string
  /** Oldest first. */
  ticks: LiveTick[]
}
