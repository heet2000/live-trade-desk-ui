import type { LiveClosedTrade, LiveInstrument, LiveSnapshot, LiveTrade } from '@desk/live-stream'

export type LiveEvent =
  | { kind: 'opened'; inst: LiveInstrument; trade: LiveTrade; firstInInstrument: boolean }
  | { kind: 'closed'; inst: LiveInstrument; trade: LiveTrade; exit: LiveClosedTrade | null }
  | { kind: 'failed'; inst: LiveInstrument; trade: LiveTrade }

/** What changed between two snapshots: new trades, closed trades (with their exit), failed closes. */
export function diff(prev: LiveSnapshot | null, next: LiveSnapshot): LiveEvent[] {
  if (!prev) return []
  const before = new Map<string, LiveTrade>()
  const openBefore = new Map<string, number>()
  for (const i of prev.instruments) {
    openBefore.set(i.instrumentId, i.trades.length)
    for (const t of i.trades) before.set(t.tradeKey, t)
  }
  const out: LiveEvent[] = []
  const now = new Set<string>()
  for (const inst of next.instruments) {
    for (const t of inst.trades) {
      now.add(t.tradeKey)
      const was = before.get(t.tradeKey)
      if (!was)
        out.push({ kind: 'opened', inst, trade: t, firstInInstrument: !openBefore.get(inst.instrumentId) })
      else if (t.status === 'close_failed' && was.status !== 'close_failed')
        out.push({ kind: 'failed', inst, trade: t })
    }
  }
  for (const pi of prev.instruments) {
    for (const t of pi.trades) {
      if (now.has(t.tradeKey)) continue
      const inst = next.instruments.find((i) => i.instrumentId === pi.instrumentId) ?? pi
      const exit = inst.closedToday.find((c) => c.tradeKey === t.tradeKey) ?? null
      out.push({ kind: 'closed', inst, trade: t, exit })
    }
  }
  return out
}

/** Open trades per instrument, for the tab strip's "first trade opens a tab" rule. */
export const openCounts = (s: LiveSnapshot) =>
  new Map(s.instruments.map((i) => [i.instrumentId, i.trades.length]))
