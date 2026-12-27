import type { StrategySummary } from '../shared/queries'

type Period = Record<string, number | string | null | undefined> | undefined

/** The strategy a run used, by the backend's name; its key while the strategy list is not there. */
export function strategyName(key: string, strategies: StrategySummary[] | undefined) {
  return strategies?.find((s) => s.key === key)?.name ?? key
}

/** The Backtests page's subtitle: only what the backend says about the run (strategy, timeframe, period). */
export function runSubtitle(
  key: string | undefined,
  strategies: StrategySummary[] | undefined,
  period: Period,
) {
  if (key === undefined) return 'Past backtest runs and their results'
  const s = strategies?.find((x) => x.key === key)
  const parts = [s?.name ?? key]
  if (s?.timeframe) parts.push(s.timeframe)
  const from = period?.from
  const to = period?.to
  if (
    (typeof from === 'string' || typeof from === 'number') &&
    (typeof to === 'string' || typeof to === 'number')
  )
    parts.push(`${String(from)} → ${String(to)}`)
  return parts.join(' · ')
}
