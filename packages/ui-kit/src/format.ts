/** Number formatting, and the time zones the desk can show. */

export type TimeZone = 'America/New_York' | 'UTC' | 'Asia/Kolkata'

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

export function num(v: number | null | undefined, digits = 2, signed = false): string {
  return v == null ? '–' : fixMinus(numberFormat(digits, digits, signed).format(v))
}
