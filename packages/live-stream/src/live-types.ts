/** Live Trades: every open paper trade of every strategy, by instrument, in rupees.
 *
 * The shapes come from the backend's OpenAPI schema (`make gen-types`); this file only gives them short names.
 * Times are UTC ISO-8601 strings. Money is in rupees (INR). Prices are in the instrument's own currency. */
import type { components } from '@desk/api-client'

type S = components['schemas']

export type LiveSnapshot = S['LiveSnapshot']
export type LiveInstrument = S['LiveInstrument']
export type LiveTrade = S['LiveTrade']
export type LiveClosedTrade = S['LiveClosedTrade']
export type LiveHistoryItem = S['LiveHistoryItem']
export type LivePricePoint = S['LivePricePoint']
export type LivePrices = S['LivePrices']
export type LiveAccepted = S['LiveAccepted']
