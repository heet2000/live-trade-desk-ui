/** Number formatting, and the time zones the desk can show. */

export type TimeZone = 'America/New_York' | 'UTC' | 'Asia/Kolkata'

const numberFormats = new Map<string, Intl.NumberFormat>()
function numberFormat(min: number, max: number, signed = false): Intl.NumberFormat {
  const key = `${min}-${max}-${signed}`
  let format = numberFormats.get(key)
  if (!format) {
    format = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: min,
      maximumFractionDigits: max,
      signDisplay: signed ? 'exceptZero' : 'auto',
    })
    numberFormats.set(key, format)
  }
  return format
}

const MINUS = '−'
const fixMinus = (text: string) => text.replace('-', MINUS)

export function price(value: number | null | undefined, digits = 2): string {
  return value == null ? '–' : fixMinus(numberFormat(digits, digits).format(value))
}

export function money(value: number | null | undefined, signed = false): string {
  return value == null ? '–' : fixMinus(numberFormat(2, 2, signed).format(value))
}

export function number(value: number | null | undefined, digits = 2, signed = false): string {
  return value == null ? '–' : fixMinus(numberFormat(digits, digits, signed).format(value))
}
