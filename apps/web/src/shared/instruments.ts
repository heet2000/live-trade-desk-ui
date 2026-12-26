import { useMutation, useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'

export type Instrument = Schemas['InstrumentOut']
export type InstrumentDetail = Schemas['InstrumentDetail']
export type CostEstimateIn = Schemas['CostEstimateIn']
export type CostEstimateOut = Schemas['CostEstimateOut']

export interface QualityResult {
  instrument_id: string
  bars: number
  expected: number
  missing: number
  spikes: number
  duplicates: number
  outside_session: number
  stale_minutes: number | null
  first: string | null
  last: string | null
  gaps: { from: string; to: string; bars: number }[]
  ok: boolean
  window_days?: number
}

const enc = encodeURIComponent

export function useInstruments() {
  return useQuery({ queryKey: ['instruments'], queryFn: () => api<Instrument[]>('/api/v1/instruments') })
}

export function useInstrument(id: string | null) {
  return useQuery({
    queryKey: ['instrument', id],
    queryFn: () => api<InstrumentDetail>(`/api/v1/instruments/${enc(id ?? '')}`),
    enabled: id !== null,
  })
}

export function useQuality(id: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['instrument-quality', id],
    queryFn: () => api<QualityResult>(`/api/v1/instruments/${enc(id ?? '')}/quality?days=1`),
    enabled: id !== null && enabled,
    retry: false,
  })
}

export function useCostEstimate() {
  return useMutation({
    mutationFn: (body: CostEstimateIn) =>
      api<CostEstimateOut>('/api/v1/costs/estimate', { method: 'POST', json: body }),
  })
}
