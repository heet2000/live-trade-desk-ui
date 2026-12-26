import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'
import { money, num, pct, rMult, signClass } from '@desk/ui-kit/format'

export type BacktestRun = Schemas['BacktestRunOut']
export type BacktestReport = Schemas['BacktestReport']
export type BacktestTrade = Schemas['BacktestTradeOut']
export type BacktestTradePage = Schemas['BacktestTradePage']
export type LabOptions = Schemas['LabOptions']

/** Metrics of one part of the run (overall, in-sample, out-of-sample), as the backend stores them. */
export interface PartMetrics {
  net_return_pct?: number | null
  cagr_pct?: number | null
  sharpe?: number | null
  sortino?: number | null
  max_drawdown_pct?: number | null
  return_over_max_dd?: number | null
  trades?: number
  trades_per_week?: number
  win_rate_pct?: number
  profit_factor?: number | null
  expectancy_r?: number
  avg_win_r?: number
  avg_loss_r?: number
  end_value?: number
  start_value?: number
  max_consecutive_losses?: number
  recovery_days?: number | null
  drawdown_peak?: string | null
  drawdown_trough?: string | null
  until?: string
  from?: string
}

export interface LabMetrics {
  overall: PartMetrics
  in_sample: PartMetrics
  out_of_sample: PartMetrics
  monthly: Record<string, number>
  exits: Record<string, Record<string, { trades: number; pnl: number }>>
  period: { from: string; to: string }
  buy_and_hold?: PartMetrics
}

export interface LabEquity {
  day: string[]
  balance: number[]
  drawdown_pct: number[]
  buy_and_hold: number[]
  split_day: string
}

export interface ScanRow {
  timeframe: string
  current: boolean
  trades: number
  net_return_pct: number | null
  sharpe: number | null
  max_drawdown_pct: number | null
  profit_factor: number | null
  win_rate_pct: number | null
  expectancy_r: number | null
}

export interface WalkWindow {
  idx: number
  train_from: string
  train_to: string
  test_from: string
  test_to: string
  chosen_params: Record<string, number>
  train_sharpe: number | null
  test_return_pct: number | null
  test_sharpe: number | null
  test_max_dd_pct: number | null
  test_trades: number
}

export interface MonteCarlo {
  runs: number
  trades: number
  seed?: number
  method?: string
  reason?: string
  final_return_pct?: Record<string, number>
  max_drawdown_pct?: Record<string, number>
  prob_loss_pct?: number
  prob_dd_worse_pct?: Record<string, number>
  histogram?: { edges: number[]; counts: number[] }
}

export interface LabRobustness {
  timeframe_scan?: { supported: boolean; rows: ScanRow[]; in_sample_until?: string; reason?: string }
  walk_forward?: {
    summary: {
      windows: number
      optimized: boolean
      oos_sharpe?: number | null
      oos_return_pct?: number
      positive_windows?: number
    }
    windows: WalkWindow[]
  }
  monte_carlo?: MonteCarlo
}

export interface LabSensitivity {
  x: string
  y: string
  x_values: number[]
  y_values: number[]
  current: [number, number]
  sharpe: (number | null)[][]
  net_return_pct?: (number | null)[][]
  max_drawdown_pct?: (number | null)[][]
  trades?: number[][]
}

export type Suggestions = Schemas['SuggestionsOut']

export interface SuggestionPart {
  net_return_pct: number | null
  sharpe: number | null
  max_drawdown_pct: number | null
  trades: number
  profit_factor: number | null
}

export interface SuggestionItem {
  changes: Record<string, number>
  from?: Record<string, number>
  why: string
  in_sample?: SuggestionPart
  out_of_sample?: SuggestionPart
  label?: 'better out of sample' | 'likely overfit' | 'no improvement'
  error?: string
}

export const labKeys = {
  runs: (sid: string) => ['lab', sid, 'runs'] as const,
  report: (sid: string, bid: string) => ['lab', sid, 'report', bid] as const,
  trades: (sid: string, bid: string) => ['lab', sid, 'trades', bid] as const,
  options: (sid: string) => ['lab', sid, 'options'] as const,
  suggestions: (sid: string, bid: string) => ['lab', sid, 'suggestions', bid] as const,
}

const base = (sid: string) => `/api/v1/strategies/${encodeURIComponent(sid)}/backtests`
export const pdfUrl = (sid: string, bid: string) => `${base(sid)}/${bid}/report.pdf`

const active = (s: string | undefined) => s === 'queued' || s === 'running'

export function useSavedRuns(sid: string) {
  return useQuery({
    queryKey: labKeys.runs(sid),
    queryFn: () => api<BacktestRun[]>(base(sid)),
    refetchInterval: (q) => (q.state.data?.some((r) => active(r.status)) ? 2000 : false),
  })
}

export function useLabOptions(sid: string) {
  return useQuery({ queryKey: labKeys.options(sid), queryFn: () => api<LabOptions>(`${base(sid)}/options`) })
}

/** The report; polled once a second while the worker is still on it. */
export function useReport(sid: string, bid: string) {
  return useQuery({
    queryKey: labKeys.report(sid, bid),
    queryFn: () => api<BacktestReport>(`${base(sid)}/${bid}`),
    refetchInterval: (q) => (active(q.state.data?.status) ? 1000 : false),
  })
}

export function useTrades(sid: string, bid: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: labKeys.trades(sid, bid),
    queryFn: ({ pageParam }) =>
      api<BacktestTradePage>(
        `${base(sid)}/${bid}/trades?limit=100${pageParam === null ? '' : `&cursor=${String(pageParam)}`}`,
      ),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled,
  })
}

export function useSuggestions(sid: string, bid: string) {
  return useQuery({
    queryKey: labKeys.suggestions(sid, bid),
    queryFn: () => api<Suggestions>(`${base(sid)}/${bid}/suggestions`),
    refetchInterval: (q) => (active(q.state.data?.status) ? 1500 : false),
  })
}

/** Monthly returns as rows of a year x month table. */
export function monthlyTable(
  monthly: Record<string, number>,
): { year: string; months: (number | null)[]; total: number }[] {
  const years = new Map<string, (number | null)[]>()
  for (const [key, v] of Object.entries(monthly)) {
    const [y = '', m = '1'] = key.split('-')
    const row = years.get(y) ?? Array<number | null>(12).fill(null)
    row[Number(m) - 1] = v
    years.set(y, row)
  }
  return [...years.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([year, months]) => ({
      year,
      months,
      total: (months.reduce<number>((acc, v) => acc * (1 + (v ?? 0) / 100), 1) - 1) * 100,
    }))
}

/** The 12 headline numbers, in the same order and format as the PDF report. */
export function kpiValues(o: PartMetrics): [string, string, string][] {
  return [
    ['Net return', pct(o.net_return_pct, 1, true), signClass(o.net_return_pct)],
    ['CAGR', pct(o.cagr_pct, 1, true), signClass(o.cagr_pct)],
    ['Sharpe', num(o.sharpe, 2), ''],
    ['Sortino', num(o.sortino, 2), ''],
    ['Max drawdown', pct(o.max_drawdown_pct, 1), 'neg'],
    ['Return / max DD', num(o.return_over_max_dd, 2), ''],
    ['Trades', num(o.trades, 0), ''],
    ['Win rate', pct(o.win_rate_pct, 1), ''],
    ['Profit factor', num(o.profit_factor, 2), ''],
    ['Expectancy', rMult(o.expectancy_r), signClass(o.expectancy_r)],
    ['End balance', money(o.end_value), ''],
    ['Max losing streak', num(o.max_consecutive_losses, 0), ''],
  ]
}
