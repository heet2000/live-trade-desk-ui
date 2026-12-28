import type { PnlDay } from '../../shared/strategyPnl'
import { addMonths } from './pnlCalendar'

export type Period = '1' | '3' | '12' | 'all'

/** The results of the last months, counted back from today. */
export function daysOf(days: PnlDay[], period: Period, today: string): PnlDay[] {
  if (period === 'all') return days
  const start = `${addMonths(today.slice(0, 7), -Number(period))}${today.slice(7)}` // "2026-02-31" sorts right too
  return days.filter((day) => day.day > start)
}

export interface CurvePoint {
  day: string
  /** Rupees, all days so far together. */
  sum: number
}

/** The P&L of all days so far, after each day. */
export function curve(days: PnlDay[]): CurvePoint[] {
  let sum = 0
  return days.map((day) => ({ day: day.day, sum: (sum += day.pnl) }))
}

/** The biggest fall of the curve from a high to a later low, as rupees below zero. */
export function biggestFall(days: PnlDay[]): number {
  let high = 0
  let fall = 0
  for (const { sum } of curve(days)) {
    high = Math.max(high, sum)
    fall = Math.min(fall, sum - high)
  }
  return fall
}

/** Round amounts for the scale, about four steps, that reach over all values and have 0 in them. */
export function scaleOf(values: number[]): number[] {
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const raw = (high - low || 1) / 4
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 5, 10].find((factor) => factor * magnitude >= raw) ?? 10) * magnitude
  const first = Math.floor(low / step)
  const last = Math.max(first + 1, Math.ceil(high / step))
  return Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step)
}

/** The places of at most `count` labels: always the first and the last, the others evenly between. */
export function labelPlaces(length: number, count: number): number[] {
  if (length <= count) return Array.from({ length }, (_, index) => index)
  return Array.from({ length: count }, (_, index) => Math.round((index * (length - 1)) / (count - 1)))
}
