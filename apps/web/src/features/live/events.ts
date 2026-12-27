import type { LiveClosedTrade, LiveInstrument, LiveSnapshot, LiveTrade } from '@desk/live-stream'

export type LiveEvent =
  | { kind: 'opened'; instrument: LiveInstrument; trade: LiveTrade; firstInInstrument: boolean }
  | { kind: 'closed'; instrument: LiveInstrument; trade: LiveTrade; exit: LiveClosedTrade | null }
  | { kind: 'failed'; instrument: LiveInstrument; trade: LiveTrade }

/** What changed between two snapshots: new trades, closed trades (with their exit), failed closes. */
export function diff(previous: LiveSnapshot | null, next: LiveSnapshot): LiveEvent[] {
  if (!previous) return []
  const before = new Map<string, LiveTrade>()
  const openBefore = new Map<string, number>()
  for (const instrument of previous.instruments) {
    openBefore.set(instrument.instrumentId, instrument.trades.length)
    for (const trade of instrument.trades) before.set(trade.tradeKey, trade)
  }
  const out: LiveEvent[] = []
  const now = new Set<string>()
  for (const instrument of next.instruments) {
    for (const trade of instrument.trades) {
      now.add(trade.tradeKey)
      const was = before.get(trade.tradeKey)
      if (!was)
        out.push({
          kind: 'opened',
          instrument,
          trade,
          firstInInstrument: !openBefore.get(instrument.instrumentId),
        })
      else if (trade.status === 'close_failed' && was.status !== 'close_failed')
        out.push({ kind: 'failed', instrument, trade })
    }
  }
  for (const earlier of previous.instruments) {
    for (const trade of earlier.trades) {
      if (now.has(trade.tradeKey)) continue
      const instrument =
        next.instruments.find((instrument) => instrument.instrumentId === earlier.instrumentId) ?? earlier
      const exit = instrument.closedToday.find((exit) => exit.tradeKey === trade.tradeKey) ?? null
      out.push({ kind: 'closed', instrument, trade, exit })
    }
  }
  return out
}

/** Open trades per instrument, for the tab strip's "first trade opens a tab" rule. */
export const openCounts = (snapshot: LiveSnapshot) =>
  new Map(snapshot.instruments.map((instrument) => [instrument.instrumentId, instrument.trades.length]))
