import type { LiveSnapshot } from '@desk/live-stream'

/** Open trades per strategy id, from the Live trades snapshot (null while Live trades is not available). */
export function openTrades(live: LiveSnapshot | null): Map<string, number> | null {
  if (!live) return null
  const byStrategy = new Map<string, number>()
  for (const i of live.instruments)
    for (const t of i.trades) byStrategy.set(t.strategyId, (byStrategy.get(t.strategyId) ?? 0) + 1)
  return byStrategy
}
