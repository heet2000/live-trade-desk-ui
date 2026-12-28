import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'
import type { DotTone } from '@desk/ui-kit'

export type HealthPart = Schemas['HealthPart']
export type HealthNumbers = Schemas['HealthNumbers']
export type Who = 'everyone' | 'people' | 'rules'

/** Every part of the desk (contract: docs/api/backend-contract.md, section 8). */
export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => api<Schemas['SystemHealth']>('/api/v1/health'),
    refetchInterval: 10_000,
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

export const count = (value: number | null) => (value === null ? NOT_KNOWN : value.toLocaleString('en-IN'))
