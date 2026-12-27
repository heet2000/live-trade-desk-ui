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
  const query = new URLSearchParams({ timeframe, ...(before === null ? {} : { before: String(before) }) })
  return api<CandlePage>(`/api/v1/charts/${encodeURIComponent(id)}/candles?${query.toString()}`)
}

const dayInIndia = (milliseconds: number) => new Date(milliseconds + 19_800_000).toISOString().slice(0, 10)

/** An instrument without a strategy as the Live page shows it: a price, and no trades. */
export function asInstrument(listed: ChartInstrument, ticks: LiveTicks | undefined): LiveInstrument {
  const tick = ticks?.last
  const last = tick?.price ?? listed.last ?? 0
  // against the close of the day before the price's own day
  const newDay = !!tick && !!listed.lastDay && dayInIndia(tick.time * 1000) > listed.lastDay
  const from = newDay ? listed.last : listed.prevClose
  return {
    instrumentId: listed.instrumentId,
    name: listed.name,
    description: listed.name,
    exchange: listed.exchange,
    unit: listed.instrumentId === HOME_INSTRUMENT ? 'g' : 'lot',
    priceDecimals: listed.priceDecimals,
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
