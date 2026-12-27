import type {
  DeskStatus,
  LiveClosedTrade,
  LiveInstrument,
  LiveSnapshot,
  LiveTick,
  LiveTrade,
} from '@desk/live-stream'

/** +1 for a buy, -1 for a sell. */
export const dir = (t: Pick<LiveTrade, 'side'>) => (t.side === 'buy' ? 1 : -1)

/** Rupees the trade makes or loses for `qty` units if the price is `price` (gross, before costs). */
export function pnlAt(inst: LiveInstrument, t: LiveTrade, price: number, qty = t.qty): number {
  return Math.round((price - t.entry) * dir(t) * qty * inst.pointValue)
}

/** Open P&L at the live price. */
export const pnl = (inst: LiveInstrument, t: LiveTrade) => pnlAt(inst, t, inst.last)

export const total = (inst: LiveInstrument, trades: LiveTrade[] = inst.trades) =>
  trades.reduce((a, t) => a + pnl(inst, t), 0)

/** What the open trades book if every stop is hit (negative when the stops lose). */
export const ifStopsHit = (inst: LiveInstrument) =>
  inst.trades.reduce((a, t) => a + pnlAt(inst, t, t.stop), 0)

/** R multiple at the live price. */
export const rMultiple = (inst: LiveInstrument, t: LiveTrade) =>
  t.initialRisk > 0 ? ((inst.last - t.entry) * dir(t)) / t.initialRisk : 0

/** The price span of the track shared by every row of a tab: stops, targets, entries and the live price. */
export function priceRange(inst: LiveInstrument): [number, number] {
  const p = inst.trades.flatMap((t) => [t.stop, t.target ?? t.entry, t.entry]).concat(inst.last)
  const lo = Math.min(...p)
  const hi = Math.max(...p)
  const pad = (hi - lo) * 0.06 || Math.max(inst.tickSize * 10, Math.abs(inst.last) * 0.001, 1)
  return [lo - pad, hi + pad]
}

/** Round step for the price axis: about five labels across the span. */
export function axisStep(lo: number, hi: number): number {
  const raw = (hi - lo) / 5
  if (raw <= 0) return 1
  const mag = 10 ** Math.floor(Math.log10(raw))
  const n = raw / mag
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * mag
}

/** A stop must stay on the losing side of the live price, a target on the winning side. */
export function stopOk(inst: LiveInstrument, t: LiveTrade, stop: number): boolean {
  return Number.isFinite(stop) && (inst.last - stop) * dir(t) > 0
}
export function targetOk(inst: LiveInstrument, t: LiveTrade, target: number | null): boolean {
  return target === null || (Number.isFinite(target) && (target - inst.last) * dir(t) > 0)
}

/** "Move stop to entry" makes sense when the trade is in profit and the stop is not already there. */
export const canStopToEntry = (inst: LiveInstrument, t: LiveTrade) =>
  t.can.editLevels && (inst.last - t.entry) * dir(t) > 0 && t.stop !== t.entry

/** Snap a price to the instrument's tick. */
export const toTick = (inst: LiveInstrument, price: number) =>
  Number((Math.round(price / inst.tickSize) * inst.tickSize).toFixed(Math.max(inst.priceDecimals, 0)))

// ------------------------------------------------------------------ words and numbers

const inrFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const priceFmt = new Map<number, Intl.NumberFormat>()

/** Rupees with Indian grouping: "+₹1,23,456", "−₹840", "₹0". `sign` false drops the + and −. */
export function inr(n: number, sign = true): string {
  const v = Math.round(n)
  const s = !sign || v === 0 ? '' : v > 0 ? '+' : '−'
  return `${s}₹${inrFmt.format(Math.abs(v))}`
}

/** "pos", "neg" or "" for a rupee amount (the sign is shown as well, so colour is never the only cue). */
export const tone = (n: number) => (Math.round(n) > 0 ? 'pos' : Math.round(n) < 0 ? 'neg' : '')

export function price(n: number, decimals: number): string {
  let f = priceFmt.get(decimals)
  if (!f) {
    f = new Intl.NumberFormat('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    priceFmt.set(decimals, f)
  }
  return f.format(n)
}

export const signed = (n: number, decimals: number) => `${n < 0 ? '−' : '+'}${price(Math.abs(n), decimals)}`

/** "3 g", "1 lot", "2 lots". */
/** A quantity as the backend counts it: 6 decimals (so 3.57 − 3 shows 0.57, not 0.5700000000000003). */
export const roundQty = (q: number) => Math.round(q * 1e6) / 1e6

export const qty = (inst: Pick<LiveInstrument, 'unit'>, q: number) =>
  `${String(roundQty(q))} ${inst.unit}${inst.unit === 'lot' && roundQty(q) !== 1 ? 's' : ''}`

/** The whole units a part close can take: at least 1 and less than what is open (the backend's rule), or
 * null when that leaves nothing (1 unit or less is open). Steps are whole units, also for ounces. */
export function partRange(open: number): { min: number; max: number } | null {
  const max = Math.ceil(roundQty(open)) - 1
  return max >= 1 ? { min: 1, max } : null
}

/** `q` kept inside the range. */
export const clampQty = (q: number, r: { min: number; max: number }) => Math.min(r.max, Math.max(r.min, q))

export const trades = (n: number) => `${String(n)} ${n === 1 ? 'trade' : 'trades'}`

/** "Buy 3 g, HAB". */
export const tradeName = (inst: LiveInstrument, t: LiveTrade) =>
  `${t.side === 'buy' ? 'Buy' : 'Sell'} ${qty(inst, t.qty)}, ${t.strategyName}`

export const EXIT_WORD: Record<string, string> = {
  target: 'Target',
  stop: 'Stop',
  trailing_stop: 'Trailing stop',
  manual: 'Closed by you',
  kill_switch: 'Kill switch',
  time: 'Time exit',
  other: 'Closed',
}

/** "Today, 09:42", "24 Dec, 10:30", or "9 Dec 2026, 14:00" when not this year, in the
 * chosen time zone. */
export function when(iso: string, tz: string, now = new Date()): string {
  const d = new Date(iso)
  const day = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: tz })
  const time = d.toLocaleTimeString('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  if (day(d) === day(now)) return `Today, ${time}`
  const otherYear = day(d).slice(0, 4) !== day(now).slice(0, 4)
  const date = d.toLocaleDateString('en-GB', {
    timeZone: tz,
    day: 'numeric',
    month: 'short',
    ...(otherYear ? { year: 'numeric' } : {}),
  })
  return `${date}, ${time}`
}

/** When prices stopped: "09:58:07" today, else with its date ("4 Jan, 09:58", "9 Dec 2026, 14:00"). */
export function stoppedAt(iso: string, tz: string, now = new Date()): string {
  const w = when(iso, tz, now)
  return w.startsWith('Today, ')
    ? new Date(iso).toLocaleTimeString('en-GB', { timeZone: tz, hourCycle: 'h23' })
    : w
}

const tickClock = new Map<string, { day: Intl.DateTimeFormat; time: Intl.DateTimeFormat }>()

/** When a tick came: "09:58:07.123" today, else with its day ("4 Jan, 09:58:07.123"). Ticks come many times
 * a second, so the formats are made once per time zone: making one costs more than the rest of the row. */
export function tickTime(at: number, tz: string, now = new Date()): string {
  let f = tickClock.get(tz)
  if (!f) {
    f = {
      day: new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: 'numeric', month: 'short' }),
      time: new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeStyle: 'medium', hourCycle: 'h23' }),
    }
    tickClock.set(tz, f)
  }
  const day = f.day.format(at)
  const time = `${f.time.format(at)}.${String(at % 1000).padStart(3, '0')}`
  return day === f.day.format(now) ? time : `${day}, ${time}`
}

/** The snapshot with the price of the newest tick, so the price and every P&L move with each tick and do
 * not wait for the next snapshot. An older tick changes nothing. */
export function atTick(
  snap: LiveSnapshot,
  instrumentId: string | undefined,
  tick: Pick<LiveTick, 'at' | 'price'> | undefined,
): LiveSnapshot {
  if (!tick) return snap
  const instruments = snap.instruments.map((i) => {
    if (i.instrumentId !== instrumentId || i.last === tick.price) return i
    if (tick.at < Date.parse(i.lastPriceAt ?? snap.asOf)) return i
    return { ...i, last: tick.price, changeToday: i.changeToday + tick.price - i.last }
  })
  return instruments.some((i, n) => i !== snap.instruments[n]) ? { ...snap, instruments } : snap
}

/** "11:48" in the chosen time zone. */
export const clock = (iso: string, tz: string) =>
  new Date(iso).toLocaleTimeString('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })

/** The text of one history line. */
export function historyText(inst: LiveInstrument, t: LiveTrade, h: LiveTrade['history'][number]): string {
  const p = h.price === null ? 'trailing' : price(h.price, inst.priceDecimals)
  switch (h.kind) {
    case 'opened':
      return `${t.side === 'buy' ? 'Bought' : 'Sold'} ${qty(inst, h.qty ?? t.qtyOpened)} at ${p}`
    case 'stop_moved':
      return `Stop moved to ${p}`
    case 'target_set':
      return `Target set to ${p}`
    case 'partly_closed':
      return `Closed ${qty(inst, h.qty ?? 0)} at ${p}`
  }
}

/** Strategy groups of a tab, in order of first trade. */
export function groups(trades: LiveTrade[]): [string, LiveTrade[]][] {
  const m = new Map<string, LiveTrade[]>()
  for (const t of trades) m.set(t.strategyName, [...(m.get(t.strategyName) ?? []), t])
  return [...m.entries()]
}

export type SortOrder = 'oldest' | 'best' | 'worst'
export const SORT_LABEL: Record<SortOrder, string> = {
  oldest: 'Oldest first',
  best: 'Best first',
  worst: 'Worst first',
}

export function sortRows(inst: LiveInstrument, rows: LiveTrade[], order: SortOrder): LiveTrade[] {
  const out = rows.slice()
  if (order === 'oldest') out.sort((a, b) => a.openedAt.localeCompare(b.openedAt))
  if (order === 'best') out.sort((a, b) => pnl(inst, b) - pnl(inst, a))
  if (order === 'worst') out.sort((a, b) => pnl(inst, a) - pnl(inst, b))
  return out
}

/** Rows of the "Closed today" list. */
export interface ClosedRow {
  key: string
  what: string
  closed: LiveClosedTrade
}

export const closedRows = (inst: LiveInstrument, withName: boolean): ClosedRow[] =>
  inst.closedToday.map((c) => {
    const what = `${c.side === 'buy' ? 'Buy' : 'Sell'} ${qty(inst, c.qty)}`
    return { key: c.tradeKey, what: withName ? `${inst.name}, ${what.toLowerCase()}` : what, closed: c }
  })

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
  if (feed.status === 'stale') return true // the backend: an open market had no price for 5 s
  if (status === 'reconnecting' || status === 'offline') return true
  return status === 'live' && heardAt > 0 && now - heardAt > SILENT_MS
}
