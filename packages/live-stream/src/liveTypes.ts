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
/** One update from the exchange (channels ticks:<instrumentId>, docs/api/backend-contract.md section 4). */
export type LiveTick = Schemas['LiveTick']
/** The best bids and asks: all levels, each time one changed. */
export type LiveDepth = Schemas['LiveDepth']
export type LiveTicksFrame = Schemas['LiveTicksFrame']
