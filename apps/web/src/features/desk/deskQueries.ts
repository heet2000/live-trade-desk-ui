import { useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'
import type { DotTone } from '@desk/ui-kit'
import { dayName } from '../../shared/days'

export type HealthPart = Schemas['HealthPart']
export type HealthNumbers = Schemas['HealthNumbers']
export type CandleGaps = Schemas['CandleGaps']
export type PriceFeedToday = Schemas['PriceFeedToday']
export type ActivityGroup = Schemas['ActivityGroup']
export type Who = 'everyone' | 'people' | 'rules'

/** Every part of the desk (contract: docs/api/backend-contract.md, section 8). */
export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => api<Schemas['SystemHealth']>('/api/v1/health'),
    refetchInterval: 10_000,
  })
}

/** Days without candles in the price history. The backend reads every file for it, so it is asked for once. */
export function useCandleGaps() {
  return useQuery({
    queryKey: ['candle gaps'],
    queryFn: () => api<CandleGaps[]>('/api/v1/fyers/gaps'),
    staleTime: 10 * 60_000,
  })
}

/** What happened on one day in India and who did it (contract: section 8). null: today. */
export function useDayActivity(day: string | null, who: Who) {
  return useQuery({
    queryKey: ['activity', day, who],
    queryFn: () => {
      const query = new URLSearchParams({ who })
      if (day) query.set('day', day)
      return api<Schemas['ActivityDay']>(`/api/v1/activity/day?${query.toString()}`)
    },
    refetchInterval: day === null ? 30_000 : false,
    placeholderData: (previous) => previous,
  })
}

export const STATUS_WORD: Record<HealthPart['status'], string> = {
  ok: 'Works',
  warning: 'Look at this',
  down: 'Down',
}
export const STATUS_TONE: Record<HealthPart['status'], DotTone> = {
  ok: 'positive',
  warning: 'warn',
  down: 'negative',
}

const NOT_KNOWN = '—'

/** "840 ms", "2.4 s". */
export const milliseconds = (value: number | null) =>
  value === null
    ? NOT_KNOWN
    : value < 1000
      ? `${String(Math.round(value))} ms`
      : `${(value / 1000).toFixed(1)} s`

/** "45 s", "12 min", "3 h". */
export const seconds = (value: number | null) =>
  value === null
    ? NOT_KNOWN
    : value < 120
      ? `${String(Math.round(value))} s`
      : value < 7200
        ? `${String(Math.floor(value / 60))} min`
        : `${String(Math.floor(value / 3600))} h`

const NAMED = 3

/** "None", "26 Jan 2026", or "12: 24 Dec 2026, 23 Dec 2026, 22 Dec 2026 and older". The days come oldest first. */
export function daysInWords(days: string[], total: number): string {
  if (total === 0) return 'None'
  const newest = days.slice(-NAMED).reverse()
  const names = newest.map((day) => dayName(day)).join(', ')
  return total > newest.length ? `${String(total)}: ${names} and older` : names
}

export const count = (value: number | null) => (value === null ? NOT_KNOWN : value.toLocaleString('en-IN'))
