import { useInfiniteQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'
import { startOfDay } from '../../shared/days'

export type ClosedTrade = Schemas['PnlTrade']

/** The closed trades of a strategy, newest first, a page at a time; of one day when `day` is set. The pages follow a cursor, so a
 * trade that closes in between moves nothing. */
export function useClosedTrades(id: string, day: string | null) {
  return useInfiniteQuery({
    queryKey: ['pnl', id, 'trades', day],
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams()
      if (day) query.set('day', day)
      if (pageParam) query.set('cursor', pageParam)
      return api<Schemas['TradePage']>(
        `/api/v1/strategies/${encodeURIComponent(id)}/trades?${query.toString()}`,
      )
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    refetchInterval: 30_000,
  })
}

/** Today's date in India, "2026-12-28": the calendar shows MCX trading dates. */
export const todayInIndia = (now = new Date()) =>
  now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

/** "2026-12" and 1 -> "2027-01". */
export function addMonths(month: string, count: number): string {
  const [year = 0, monthNumber = 1] = month.split('-').map(Number)
  return new Date(Date.UTC(year, monthNumber - 1 + count, 1)).toISOString().slice(0, 7)
}

/** The dates of a month in weeks from Monday; null: a day of another month. Saturday and Sunday are there only with
 * `weekend`: the market is nearly always closed then. */
export function weeks(month: string, weekend: boolean): (string | null)[][] {
  const [year = 0, monthNumber = 1] = month.split('-').map(Number)
  const before = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  const cells: (string | null)[] = Array.from({ length: Math.ceil((before + days) / 7) * 7 }, (_, index) => {
    const dayOfMonth = index - before + 1
    return dayOfMonth >= 1 && dayOfMonth <= days ? `${month}-${String(dayOfMonth).padStart(2, '0')}` : null
  })
  return Array.from({ length: cells.length / 7 }, (_, week) =>
    cells.slice(week * 7, week * 7 + (weekend ? 7 : 5)),
  ).filter((week) => week.some((date) => date !== null))
}

export const isWeekend = (day: string) => [0, 6].includes(startOfDay(day).getUTCDay())

const WEAKEST = 14
const STRONGEST = 44
/** How strong the colour of a day is, in percent, against the biggest profit or loss of its month. 0: neither. */
export function strength(pnl: number, biggest: number): number {
  if (Math.round(pnl) === 0 || biggest <= 0) return 0
  return Math.round(WEAKEST + (STRONGEST - WEAKEST) * Math.min(1, Math.abs(pnl) / biggest))
}

/** Rupees for a narrow cell, at most 6 characters: "+840", "−1,260", "−12k", "+2.1L" (lakh). */
export function shortAmount(amount: number): string {
  const rounded = Math.abs(Math.round(amount))
  const sign = rounded === 0 ? '' : amount > 0 ? '+' : '−'
  const short = (value: number) => String(value < 9.95 ? Math.round(value * 10) / 10 : Math.round(value))
  if (rounded < 10_000) return `${sign}${rounded.toLocaleString('en-IN')}`
  return `${sign}${rounded < 99_500 ? `${short(rounded / 1000)}k` : `${short(rounded / 100_000)}L`}`
}
