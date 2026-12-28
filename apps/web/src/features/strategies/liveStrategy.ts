import type { LiveInstrument, LiveSnapshot } from '@desk/live-stream'
import { tradedInstruments, type Strategy } from '../../shared/registry'

/** What Live knows about one strategy now. */
export interface LiveStrategy {
  /** The instruments it trades, as far as Live has them. */
  instruments: LiveInstrument[]
  openTrades: number
  /** Why it opens nothing new now; reads well after "because". */
  heldBack: string | null
}

/** null while Live is not available. */
export function liveStrategy(live: LiveSnapshot | null, strategy: Strategy): LiveStrategy | null {
  if (!live) return null
  const ids = tradedInstruments([strategy])
  const instruments = live.instruments.filter((instrument) => ids.includes(instrument.instrumentId))
  return {
    instruments,
    openTrades: live.instruments
      .flatMap((instrument) => instrument.trades)
      .filter((trade) => trade.strategyId === strategy.strategyId).length,
    heldBack: instruments.find((instrument) => instrument.heldBack)?.heldBack ?? null,
  }
}
