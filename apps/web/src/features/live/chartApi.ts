import { useQuery } from '@tanstack/react-query'

import { api, type components } from '@desk/api-client'
import type { LiveInstrument, LiveTicks } from '@desk/live-stream'
import type { CandlePage, Timeframe } from './candles'

export type ChartInstrument = components['schemas']['ChartInstrument']

/** The engine's own instrument: its chart shows when nothing else is chosen. */
export const HOME_INSTRUMENT = 'MCX-GOLDPETAL'

/** Every instrument with candles on the backend (contract: docs/api/backend-contract.md, section 7). */
export function useChartInstruments() {
  return useQuery({
    queryKey: ['charts'],
    queryFn: () => api<ChartInstrument[]>('/api/v1/charts'),
    staleTime: 10 * 60_000,
  })
}

export function fetchCandles(id: string, timeframe: Timeframe, before: number | null): Promise<CandlePage> {
  const q = new URLSearchParams({ timeframe, ...(before === null ? {} : { before: String(before) }) })
  return api<CandlePage>(`/api/v1/charts/${encodeURIComponent(id)}/candles?${q.toString()}`)
}

const dayInIndia = (at: number) => new Date(at + 19_800_000).toISOString().slice(0, 10)

/** An instrument without a strategy as the Live page shows it: a price, and no trades. */
export function asInstrument(c: ChartInstrument, ticks: LiveTicks | undefined): LiveInstrument {
  const tick = ticks?.last
  const last = tick?.price ?? c.last ?? 0
  // against the close of the day before the price's own day
  const newDay = !!tick && !!c.lastDay && dayInIndia(tick.time * 1000) > c.lastDay
  const from = newDay ? c.last : c.prevClose
  return {
    instrumentId: c.instrumentId,
    name: c.name,
    description: c.name,
    exchange: c.exchange,
    unit: c.instrumentId === HOME_INSTRUMENT ? 'g' : 'lot',
    priceDecimals: c.priceDecimals,
    tickSize: 1,
    pointValue: 1,
    last,
    changeToday: from === null ? 0 : last - from,
    lastPriceAt: tick ? new Date(tick.at).toISOString() : null,
    bookedToday: 0,
    trades: [],
    closedToday: [],
  }
}
