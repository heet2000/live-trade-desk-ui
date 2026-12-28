import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'
import type { DotTone } from '@desk/ui-kit'

export type HealthPart = Schemas['HealthPart']
export type HealthNumbers = Schemas['HealthNumbers']
export type CandleGaps = Schemas['CandleGaps']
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

/** What happened and who did it, newest first, a page at a time. */
export function useActivity(who: Who) {
  return useInfiniteQuery({
    queryKey: ['activity', who],
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams({ who })
      if (pageParam) query.set('cursor', pageParam)
      return api<Schemas['ActivityPage']>(`/api/v1/activity?${query.toString()}`)
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    refetchInterval: 30_000,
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

const KIND_WORD: Record<string, string> = {
  day: 'New day',
  levels: 'Price levels',
  signal: 'Signal',
  skip: 'Skipped',
  entry: 'Opened',
  exit: 'Closed',
  stop_moved: 'Stop moved',
  limit: 'Limit reached',
  alert: 'Warning',
  paused: 'Paused',
  paper_trading: 'Resumed',
}
/** A kind that this version of the app does not know shows as the backend names it. */
export const kindWord = (kind: string) => KIND_WORD[kind] ?? kind.replaceAll('_', ' ')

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

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const NAMED = 3

/** "None", "26 Jan 2026", or "12: 24 Dec 2026, 23 Dec 2026, 22 Dec 2026 and older". The days come oldest first. */
export function daysInWords(days: string[], total: number): string {
  if (total === 0) return 'None'
  const newest = days.slice(-NAMED).reverse()
  const names = newest.map((day) => dayFormat.format(new Date(day))).join(', ')
  return total > newest.length ? `${String(total)}: ${names} and older` : names
}

export const count = (value: number | null) => (value === null ? NOT_KNOWN : value.toLocaleString('en-IN'))
