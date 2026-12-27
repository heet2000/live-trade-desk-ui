/** Words and numbers of trades, the same on every page. */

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

export const trades = (n: number) => `${String(n)} ${n === 1 ? 'trade' : 'trades'}`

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
