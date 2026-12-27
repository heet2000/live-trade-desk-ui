import { useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'

export type Strategy = Schemas['StrategyOut']
export type StrategyState = Strategy['state']

export const registryKeys = {
  all: ['registry'] as const,
  detail: (id: string) => ['registry', id] as const,
  rulesPdf: (id: string, version: number) => ['registry', id, 'rules.pdf', version] as const,
}

export const STATE_LABEL: Record<StrategyState, string> = {
  PAPER_TRADING: 'Paper trading',
  PAUSED: 'Paused',
}

/** Chip colour per state (theme variables). */
export const STATE_COLOR: Record<StrategyState, string> = {
  PAPER_TRADING: 'var(--pos)',
  PAUSED: 'var(--warn)',
}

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
