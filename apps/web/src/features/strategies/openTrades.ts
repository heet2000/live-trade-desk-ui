import type { LiveSnapshot } from '@desk/live-stream'

/** Open trades per strategy id, from the Live trades snapshot (null while Live trades is not available). */
export function openTrades(live: LiveSnapshot | null): Map<string, number> | null {
  if (!live) return null
  const byStrategy = new Map<string, number>()
  for (const instrument of live.instruments)
    for (const trade of instrument.trades)
      byStrategy.set(trade.strategyId, (byStrategy.get(trade.strategyId) ?? 0) + 1)
  return byStrategy
}
