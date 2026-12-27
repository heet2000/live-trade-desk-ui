import { useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'
import type { JournalEntryView } from '@desk/live-stream'

export interface JournalStats {
  strategyId: string
  trades: number
  wins: number
  winRate: number
  pnl: number
  costs: number
  profitFactor: number | null
  avgR: number
  totalR: number
  bestR: number
  worstR: number
  avgMaeR: number
  avgMfeR: number
  avgMinutes: number
  firstExit: string | null
  lastExit: string | null
  exitReasons: Record<string, number>
}

export interface JournalFilter {
  strategyId: string
  mode: '' | 'paper' | 'backtest' | 'live'
  exitReason: string
  from: string
  to: string
}

export const EMPTY_FILTER: JournalFilter = { strategyId: '', mode: '', exitReason: '', from: '', to: '' }

export function filterQuery(f: JournalFilter): string {
  const q = new URLSearchParams()
  if (f.strategyId) q.set('strategyId', f.strategyId)
  if (f.mode) q.set('mode', f.mode)
  if (f.exitReason) q.set('exitReason', f.exitReason)
  if (f.from) q.set('from', f.from)
  if (f.to) q.set('to', f.to)
  return q.toString()
}

export function useJournalEntries(f: JournalFilter) {
  const qs = filterQuery(f)
  return useQuery({
    queryKey: ['journal-v2', 'entries', qs],
    queryFn: () => api<JournalEntryView[]>(`/api/v1/journal/entries?${qs}${qs ? '&' : ''}limit=1000`),
    placeholderData: (prev) => prev,
  })
}

export function useJournalStats(f: JournalFilter) {
  const qs = filterQuery(f)
  return useQuery({
    queryKey: ['journal-v2', 'stats', qs],
    queryFn: () => api<JournalStats[]>(`/api/v1/journal/stats${qs ? `?${qs}` : ''}`),
    placeholderData: (prev) => prev,
  })
}

const CSV_COLS: (keyof JournalEntryView)[] = [
  'tradeId',
  'strategyId',
  'strategyVersion',
  'mode',
  'instrumentId',
  'tag',
  'side',
  'qty',
  'entryAt',
  'entryPrice',
  'exitAt',
  'exitPrice',
  'exitReason',
  'rMultiple',
  'maeR',
  'mfeR',
  'slippage',
  'costs',
  'pnl',
]

/** The rows on screen as CSV (UTC times, as stored). */
export function toCsv(rows: JournalEntryView[]): string {
  const cell = (v: string | number) => {
    const s = String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [CSV_COLS.join(','), ...rows.map((r) => CSV_COLS.map((c) => cell(r[c])).join(','))].join('\n')
}

export type DriftReport = Schemas['DriftReport']
export type DriftAlert = Schemas['AlertOut']

export function useDrift(strategyId: string) {
  return useQuery({
    queryKey: ['journal-v2', 'drift', strategyId],
    queryFn: () => api<DriftReport>(`/api/v1/strategies/${encodeURIComponent(strategyId)}/drift`),
    enabled: strategyId !== '',
  })
}

export function useDriftAlerts() {
  return useQuery({
    queryKey: ['journal-v2', 'alerts'],
    queryFn: () => api<DriftAlert[]>('/api/v1/alerts?limit=20'),
  })
}

/** Strategies whose latest alert is a drift that has not cleared, newest first. */
export function openDrift(alerts: DriftAlert[]): DriftAlert[] {
  const latest = new Map<string, DriftAlert>()
  for (const a of alerts) if (!latest.has(a.strategyId)) latest.set(a.strategyId, a) // newest first
  return [...latest.values()].filter((a) => a.kind === 'drift')
}
