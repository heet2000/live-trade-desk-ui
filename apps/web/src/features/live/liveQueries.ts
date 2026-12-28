import { useMutation, useQuery } from '@tanstack/react-query'

import { api } from '@desk/api-client'
import { useDesk } from '@desk/live-stream'
import type { LiveSnapshot, LiveTrade } from '@desk/live-stream'

/** Live Trades API (contract: docs/api/backend-contract.md, section 3). */
const BASE = '/api/v1/live'

export const liveKeys = { snapshot: ['live', 'snapshot'] as const }

/** First paint: the REST snapshot, then the `live:summary` channel keeps the store current. */
export function useLiveSnapshot() {
  return useQuery({
    queryKey: liveKeys.snapshot,
    queryFn: async () => {
      const snapshot = await api<LiveSnapshot>(BASE)
      useDesk.getState().seedLive(snapshot)
      return snapshot
    },
    staleTime: 30_000,
  })
}

/** A new key per user action, so a double click or a retry after a timeout does nothing twice. */
const once = () => ({ 'Idempotency-Key': crypto.randomUUID() })

export interface Accepted {
  accepted: string[]
}

const encoder = encodeURIComponent

export function closeTrade(tradeKey: string, qty: number | null) {
  return api<Accepted>(`${BASE}/trades/${encoder(tradeKey)}/close`, {
    method: 'POST',
    headers: once(),
    json: { qty },
  })
}

export function setLevels(tradeKey: string, stop: number, target: number | null) {
  return api<LiveTrade>(`${BASE}/trades/${encoder(tradeKey)}/levels`, {
    method: 'PATCH',
    headers: once(),
    json: { stop, target },
  })
}

export function closeInstrument(instrumentId: string, pauseStrategies: boolean) {
  return api<Accepted>(`${BASE}/instruments/${encoder(instrumentId)}/close-all`, {
    method: 'POST',
    headers: once(),
    json: { pauseStrategies },
  })
}

export function stopEverything() {
  return api<Accepted>(`${BASE}/kill-switch`, { method: 'POST', headers: once(), json: { confirm: 'STOP' } })
}

export const useStopEverything = () => useMutation({ mutationFn: stopEverything })

/** Open trades across every instrument, for the badge on Live in the left rail. */
export function useOpenTradeCount(): number {
  return useDesk(
    (state) => state.live?.instruments.reduce((sum, instrument) => sum + instrument.trades.length, 0) ?? 0,
  )
}
