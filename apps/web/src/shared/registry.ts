import { useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'

export type Strategy = Schemas['StrategyOut']
export type StrategyState = Strategy['state']

export const registryKeys = {
  all: ['registry'] as const,
  detail: (id: string) => ['registry', id] as const,
  rules: (id: string) => ['registry', id, 'rules'] as const,
  rulesPdf: (id: string, version: number) => ['registry', id, 'rules.pdf', version] as const,
}

export const STATE_LABEL: Record<StrategyState, string> = {
  PAPER_TRADING: 'Paper trading',
  PAUSED: 'Paused',
}

/** Chip colour per state (theme variables). */
export const STATE_TONE: Record<StrategyState, 'positive' | 'warn'> = {
  PAPER_TRADING: 'positive',
  PAUSED: 'warn',
}

/** The ids on Live of what the strategies trade: "MCX:GOLDPETAL" is "MCX-GOLDPETAL" there. */
export const tradedInstruments = (strategies: Strategy[] | undefined) =>
  (strategies ?? []).flatMap((strategy) => strategy.instruments.map((symbol) => symbol.replaceAll(':', '-')))

export function useRegistry() {
  return useQuery({
    queryKey: registryKeys.all,
    queryFn: () => api<Strategy[]>('/api/v1/strategies'),
  })
}

export function useRegistryDetail(id: string) {
  return useQuery({
    queryKey: registryKeys.detail(id),
    queryFn: () => api<Strategy>(`/api/v1/strategies/${encodeURIComponent(id)}`),
  })
}
