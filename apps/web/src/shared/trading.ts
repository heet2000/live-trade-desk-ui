/** Words and numbers of trades, the same on every page. */

const rupeeFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const priceFormat = new Map<number, Intl.NumberFormat>()

/** Rupees with Indian grouping: "+₹1,23,456", "−₹840", "₹0". `sign` false drops the + and −. */
export function inr(value: number, sign = true): string {
  const rounded = Math.round(value)
  const prefix = !sign || rounded === 0 ? '' : rounded > 0 ? '+' : '−'
  return `${prefix}₹${rupeeFormat.format(Math.abs(rounded))}`
}

/** "positive", "negative" or "" for a rupee amount (the sign is shown as well, so colour is never the only cue). */
export const tone = (value: number) =>
  Math.round(value) > 0 ? 'positive' : Math.round(value) < 0 ? 'negative' : ''

export function price(value: number, decimals: number): string {
  let format = priceFormat.get(decimals)
  if (!format) {
    format = new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
    priceFormat.set(decimals, format)
  }
  return format.format(value)
}

export const trades = (count: number) => `${String(count)} ${count === 1 ? 'trade' : 'trades'}`

export const EXIT_WORD: Record<string, string> = {
  target: 'Target',
  stop: 'Stop',
  trailing_stop: 'Trailing stop',
  manual: 'Closed by you',
  kill_switch: 'Kill switch',
  time: 'Time exit',
  other: 'Closed',
}

/** "09:42", or "09:42:07" with the seconds. */
export const timeOfDay = (iso: string, timeZone: string, seconds = false) =>
  new Date(iso).toLocaleTimeString('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    ...(seconds ? { second: '2-digit' } : {}),
    hourCycle: 'h23',
  })

/** "Today, 09:42", "24 Dec, 10:30", or "9 Dec 2026, 14:00" when not this year, in the
 * chosen time zone. */
export function when(iso: string, timeZone: string, now = new Date()): string {
  const moment = new Date(iso)
  const day = (instant: Date) => instant.toLocaleDateString('en-CA', { timeZone })
  const time = timeOfDay(iso, timeZone)
  if (day(moment) === day(now)) return `Today, ${time}`
  const otherYear = day(moment).slice(0, 4) !== day(now).slice(0, 4)
  const date = moment.toLocaleDateString('en-GB', {
    timeZone,
    day: 'numeric',
    month: 'short',
    ...(otherYear ? { year: 'numeric' } : {}),
  })
  return `${date}, ${time}`
}
