/** Number and time formatting. Times arrive as UTC epoch (ms or s) and are shown in the chosen zone. */

export type TimeZone = 'America/New_York' | 'UTC' | 'Asia/Kolkata'

export const TZ_LABEL: Record<TimeZone, string> = {
  'America/New_York': 'NY',
  UTC: 'UTC',
  'Asia/Kolkata': 'IST',
}

const nf = new Map<string, Intl.NumberFormat>()
function numberFormat(min: number, max: number, signed = false): Intl.NumberFormat {
  const key = `${min}-${max}-${signed}`
  let f = nf.get(key)
  if (!f) {
    f = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: min,
      maximumFractionDigits: max,
      signDisplay: signed ? 'exceptZero' : 'auto',
    })
    nf.set(key, f)
  }
  return f
}

const MINUS = '−'
const fixMinus = (s: string) => s.replace('-', MINUS)

export function price(v: number | null | undefined, digits = 2): string {
  return v == null ? '–' : fixMinus(numberFormat(digits, digits).format(v))
}

export function money(v: number | null | undefined, signed = false): string {
  return v == null ? '–' : fixMinus(numberFormat(2, 2, signed).format(v))
}

export function pct(v: number | null | undefined, digits = 1, signed = false): string {
  return v == null ? '–' : `${fixMinus(numberFormat(digits, digits, signed).format(v))}%`
}

export function num(v: number | null | undefined, digits = 2, signed = false): string {
  return v == null ? '–' : fixMinus(numberFormat(digits, digits, signed).format(v))
}

export function rMult(v: number | null | undefined): string {
  return v == null ? '–' : `${num(v, 1, true)}R`
}

export function signClass(v: number | null | undefined): string {
  if (v == null || v === 0) return ''
  return v > 0 ? 'pos' : 'neg'
}

const df = new Map<string, Intl.DateTimeFormat>()
function dateFormat(tz: TimeZone, kind: 'time' | 'datetime' | 'date' | 'short'): Intl.DateTimeFormat {
  const key = `${tz}-${kind}`
  let f = df.get(key)
  if (!f) {
    const base: Intl.DateTimeFormatOptions = { timeZone: tz, hourCycle: 'h23' }
    const opts: Intl.DateTimeFormatOptions =
      kind === 'time'
        ? { ...base, hour: '2-digit', minute: '2-digit' }
        : kind === 'date'
          ? { ...base, year: 'numeric', month: '2-digit', day: '2-digit' }
          : kind === 'short'
            ? { ...base, month: 'short', day: 'numeric' }
            : {
                ...base,
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              }
    f = new Intl.DateTimeFormat('en-CA', opts)
    df.set(key, f)
  }
  return f
}

/** epoch milliseconds -> "HH:MM" in the zone */
export function timeOf(ms: number | null | undefined, tz: TimeZone): string {
  return ms == null ? '–' : dateFormat(tz, 'time').format(ms)
}

/** epoch milliseconds -> "YYYY-MM-DD HH:MM" in the zone */
export function dateTime(ms: number | null | undefined, tz: TimeZone): string {
  return ms == null ? '–' : dateFormat(tz, 'datetime').format(ms).replace(',', '')
}

export function dateOf(ms: number | null | undefined, tz: TimeZone): string {
  return ms == null ? '–' : dateFormat(tz, 'date').format(ms)
}

export function shortDate(ms: number, tz: TimeZone): string {
  return dateFormat(tz, 'short').format(ms)
}

export function duration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  if (h < 48) return `${h} h ${minutes % 60} min`
  return `${Math.floor(h / 24)} d ${h % 24} h`
}

export const TAG_LABEL: Record<string, string> = {
  'A-TOKYO': 'A · Tokyo',
  'A-NY': 'A · New York',
  'B-TREND': 'B · Trend',
}

export const EXIT_LABEL: Record<string, string> = {
  target: 'Target',
  stop: 'Stop',
  trailing: 'Trailing stop',
  breakeven: 'Breakeven',
  daily_check: 'End of day',
  max_hold: 'Max hold',
  time_exit: 'Time exit',
  end_of_data: 'End of data',
  kill_switch: 'Kill switch',
  risk_flatten: 'Risk flatten',
  signal_exit: 'Opposite signal',
  // normalised exit reasons of the multi-strategy journal (design doc 5.3)
  sl: 'Stop loss',
  tp: 'Target',
  trailing_sl: 'Trailing stop',
  trailing_tp: 'Trailing target',
  time: 'Time exit',
  manual: 'Manual',
  session_end: 'Session end',
  signal: 'Strategy signal',
}
