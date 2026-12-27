import { useMutation, useQuery } from '@tanstack/react-query'

import { api, ApiError } from '@desk/api-client'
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
      const snap = await api<LiveSnapshot>(BASE)
      useDesk.getState().seedLive(snap)
      return snap
    },
    staleTime: 30_000,
  })
}

/** The backend has no Live Trades API (404 or 501 without a code): show "not available yet", not an error.
 * A 404 with a code (TRADE_NOT_FOUND, INSTRUMENT_NOT_FOUND) is the API's own answer: show its message. */
export const notBuilt = (err: unknown) =>
  err instanceof ApiError && err.code === null && (err.status === 404 || err.status === 501)

/** A new key per user action, so a double click or a retry after a timeout does nothing twice. */
const once = () => ({ 'Idempotency-Key': crypto.randomUUID() })

export interface Accepted {
  accepted: string[]
}

const enc = encodeURIComponent

export function closeTrade(tradeKey: string, qty: number | null) {
  return api<Accepted>(`${BASE}/trades/${enc(tradeKey)}/close`, {
    method: 'POST',
    headers: once(),
    json: { qty },
  })
}

export function setLevels(tradeKey: string, stop: number, target: number | null) {
  return api<LiveTrade>(`${BASE}/trades/${enc(tradeKey)}/levels`, {
    method: 'PATCH',
    headers: once(),
    json: { stop, target },
  })
}

export function closeInstrument(instrumentId: string, pauseStrategies: boolean) {
  return api<Accepted>(`${BASE}/instruments/${enc(instrumentId)}/close-all`, {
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
  return useDesk((s) => s.live?.instruments.reduce((a, i) => a + i.trades.length, 0) ?? 0)
}
