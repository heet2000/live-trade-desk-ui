import type { DeskStatus, LiveInstrument, LiveSnapshot, LiveTick, LiveTrade } from '@desk/live-stream'
import { price, when } from '../../shared/trading'

export { EXIT_WORD, inr, price, tone, trades, when } from '../../shared/trading'

/** +1 for a buy, -1 for a sell. */
export const dir = (trade: Pick<LiveTrade, 'side'>) => (trade.side === 'buy' ? 1 : -1)

/** Rupees the trade makes or loses for `qty` units if the price is `price` (gross, before costs). */
export function pnlAt(instrument: LiveInstrument, trade: LiveTrade, price: number, qty = trade.qty): number {
  return Math.round((price - trade.entry) * dir(trade) * qty * instrument.pointValue)
}

/** Open P&L at the live price. */
export const pnl = (instrument: LiveInstrument, trade: LiveTrade) => pnlAt(instrument, trade, instrument.last)

export const total = (instrument: LiveInstrument, trades: LiveTrade[] = instrument.trades) =>
  trades.reduce((sum, trade) => sum + pnl(instrument, trade), 0)

/** R multiple at the live price. */
export const riskMultiple = (instrument: LiveInstrument, trade: LiveTrade) =>
  trade.initialRisk > 0 ? ((instrument.last - trade.entry) * dir(trade)) / trade.initialRisk : 0

/** A stop must stay on the losing side of the live price, a target on the winning side. */
export function stopOk(instrument: LiveInstrument, trade: LiveTrade, stop: number): boolean {
  return Number.isFinite(stop) && (instrument.last - stop) * dir(trade) > 0
}
export function targetOk(instrument: LiveInstrument, trade: LiveTrade, target: number | null): boolean {
  return target === null || (Number.isFinite(target) && (target - instrument.last) * dir(trade) > 0)
}

/** "Move stop to entry" makes sense when the trade is in profit and the stop is not already there. */
export const canStopToEntry = (instrument: LiveInstrument, trade: LiveTrade) =>
  trade.can.editLevels && (instrument.last - trade.entry) * dir(trade) > 0 && trade.stop !== trade.entry

// ------------------------------------------------------------------ words and numbers

export const signed = (value: number, decimals: number) =>
  `${value < 0 ? '−' : '+'}${price(Math.abs(value), decimals)}`

/** A quantity as the backend counts it: 6 decimals (so 3.57 − 3 shows 0.57, not 0.5700000000000003). */
export const roundQty = (quantity: number) => Math.round(quantity * 1e6) / 1e6

/** "3 g", "1 lot", "1,11,038 g". */
export const qty = (instrument: Pick<LiveInstrument, 'unit'>, quantity: number) =>
  `${roundQty(quantity).toLocaleString('en-IN', { maximumFractionDigits: 6 })} ${instrument.unit}${instrument.unit === 'lot' && roundQty(quantity) !== 1 ? 's' : ''}`

/** The unit as the head of a column: "Grams", "Lots". */
export const unitName = (instrument: Pick<LiveInstrument, 'unit'>) => {
  switch (instrument.unit) {
    case 'g':
      return 'Grams'
    case 'kg':
      return 'Kilograms'
    case 'lot':
      return 'Lots'
    default:
      return instrument.unit
  }
}

/** The whole units a part close can take: at least 1 and less than what is open (the backend's rule), or
 * null when that leaves nothing (1 unit or less is open). Steps are whole units, also for ounces. */
export function partRange(open: number): { min: number; max: number } | null {
  const max = Math.ceil(roundQty(open)) - 1
  return max >= 1 ? { min: 1, max } : null
}

/** `q` kept inside the range. */
export const clampQty = (quantity: number, range: { min: number; max: number }) =>
  Math.min(range.max, Math.max(range.min, quantity))

/** "Buy 3 g, HAB". */
export const tradeName = (instrument: LiveInstrument, trade: LiveTrade) =>
  `${trade.side === 'buy' ? 'Buy' : 'Sell'} ${qty(instrument, trade.qty)}, ${trade.strategyName}`

/** When prices stopped: "09:58:07" today, else with its date ("4 Jan, 09:58", "9 Dec 2026, 14:00"). */
export function stoppedAt(iso: string, timeZone: string, now = new Date()): string {
  const closedWhen = when(iso, timeZone, now)
  return closedWhen.startsWith('Today, ')
    ? new Date(iso).toLocaleTimeString('en-GB', { timeZone, hourCycle: 'h23' })
    : closedWhen
}

/** The snapshot with the prices of the newest ticks, so the price and every P&L move with each tick and do
 * not wait for the next snapshot. An older tick changes nothing. */
export function atTicks(
  snapshot: LiveSnapshot,
  ticks: Record<string, { last: Pick<LiveTick, 'at' | 'price'> }>,
): LiveSnapshot {
  const instruments = snapshot.instruments.map((instrument) => {
    const tick = ticks[instrument.instrumentId]?.last
    if (!tick || instrument.last === tick.price) return instrument
    if (tick.at < Date.parse(instrument.lastPriceAt ?? snapshot.asOf)) return instrument
    return {
      ...instrument,
      last: tick.price,
      changeToday: instrument.changeToday + tick.price - instrument.last,
    }
  })
  return instruments.some((instrument, index) => instrument !== snapshot.instruments[index])
    ? { ...snapshot, instruments }
    : snapshot
}

/** The text of one history line. */
export function historyText(
  instrument: LiveInstrument,
  trade: LiveTrade,
  entry: LiveTrade['history'][number],
): string {
  const shownPrice = entry.price === null ? 'trailing' : price(entry.price, instrument.priceDecimals)
  switch (entry.kind) {
    case 'opened':
      return `${trade.side === 'buy' ? 'Bought' : 'Sold'} ${qty(instrument, entry.qty ?? trade.qtyOpened)} at ${shownPrice}`
    case 'stop_moved':
      return `Stop moved to ${shownPrice}`
    case 'target_set':
      return `Target set to ${shownPrice}`
    case 'partly_closed':
      return `Closed ${qty(instrument, entry.qty ?? 0)} at ${shownPrice}`
  }
}

/** Strategy groups of a tab, in order of first trade. */
export function groups(trades: LiveTrade[]): [string, LiveTrade[]][] {
  const byStrategy = new Map<string, LiveTrade[]>()
  for (const trade of trades)
    byStrategy.set(trade.strategyName, [...(byStrategy.get(trade.strategyName) ?? []), trade])
  return [...byStrategy.entries()]
}

/** The socket counts as dead after this long without any message: the server sends a heartbeat every 10 s
 * when it has nothing else to say, and answers this page's ping every 10 s. */
export const SILENT_MS = 25_000

/** Whether the P&L on screen may be old. Not because no frame came: the backend sends live:summary only
 * when something changed, so with no open trade or a closed market it can be quiet for hours. */
export function pricesStopped(
  feed: LiveSnapshot['feed'],
  status: DeskStatus,
  heardAt: number,
  now: number,
): boolean {
  // the backend: an open market had no price for 5 s, or its engine does not run
  if (feed.status === 'stale' || feed.status === 'offline') return true
  if (status === 'reconnecting' || status === 'offline') return true
  return status === 'live' && heardAt > 0 && now - heardAt > SILENT_MS
}
