import { useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'

export type StrategyPnl = Schemas['StrategyPnl']
export type PnlDay = Schemas['PnlDay']
export type PnlTrade = Schemas['PnlTrade']

/** Closed trades of one strategy (contract: docs/api/backend-contract.md, section 2). A trade can close at
 * any moment while the market is open, so the page asks again every half minute. */
export function useStrategyPnl(id: string | undefined) {
  return useQuery({
    queryKey: ['pnl', id],
    queryFn: () => api<StrategyPnl>(`/api/v1/strategies/${encodeURIComponent(id ?? '')}/pnl`),
    enabled: id !== undefined,
    refetchInterval: 30_000,
  })
}

/** Today's date in India, "2026-12-28": the calendar shows MCX trading dates. */
export const todayInIndia = (now = new Date()) =>
  now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

/** "2026-12" and 1 -> "2027-01". */
export function addMonths(month: string, n: number): string {
  const [y = 0, m = 1] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)
}

/** The dates of a month in weeks from Monday to Sunday; null: a day of another month. */
export function weeks(month: string): (string | null)[][] {
  const [y = 0, m = 1] = month.split('-').map(Number)
  const before = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const cells: (string | null)[] = Array.from({ length: Math.ceil((before + days) / 7) * 7 }, (_, i) => {
    const d = i - before + 1
    return d >= 1 && d <= days ? `${month}-${String(d).padStart(2, '0')}` : null
  })
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7))
}

/** How dark a day is: 1 (small) to 4 (big), against the biggest profit or loss of its month; 0: neither. */
export function level(pnl: number, biggest: number): number {
  if (Math.round(pnl) === 0 || biggest <= 0) return 0
  return Math.min(4, Math.max(1, Math.ceil((Math.abs(pnl) / biggest) * 4)))
}

const utc = (iso: string) => new Date(`${iso.length === 7 ? `${iso}-01` : iso}T00:00:00Z`)

/** "December 2026" */
export const monthName = (month: string) =>
  utc(month).toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' })

/** "30 Dec 2026" */
export const dayName = (day: string) =>
  utc(day).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })

/** A rupee amount for a narrow cell, at most 6 characters: "+₹840", "−₹1.2k", "−₹12k", "+₹2.1L" (lakh). */
export function inrShort(n: number): string {
  const v = Math.abs(Math.round(n))
  const s = v === 0 ? '' : n > 0 ? '+' : '−'
  const short = (x: number) => String(x < 9.95 ? Math.round(x * 10) / 10 : Math.round(x))
  return `${s}₹${v < 1000 ? String(v) : v < 99_500 ? `${short(v / 1000)}k` : `${short(v / 100_000)}L`}`
}
