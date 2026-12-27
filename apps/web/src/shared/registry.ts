import { useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'

export type RegistryRow = Schemas['RegistryRow']
export type RegistryDetail = Schemas['RegistryDetail']
export type LifecycleState = RegistryRow['state']

export const registryKeys = {
  all: ['registry'] as const,
  detail: (id: string) => ['registry', id] as const,
  rulesPdf: (id: string, version: number | null) => ['registry', id, 'rules.pdf', version] as const,
}

export const STATE_LABEL: Record<LifecycleState, string> = {
  DRAFT: 'Draft',
  SPEC_CONFIRMED: 'Spec confirmed',
  BACKTESTED: 'Backtested',
  APPROVED: 'Approved',
  PAPER_TRADING: 'Paper trading',
  LIVE: 'Live',
  PAUSED: 'Paused',
  RETIRED: 'Retired',
}

/** Chip colour per lifecycle state (theme variables). */
export const STATE_COLOR: Record<LifecycleState, string> = {
  DRAFT: 'var(--muted)',
  SPEC_CONFIRMED: 'var(--muted)',
  BACKTESTED: 'var(--accent)',
  APPROVED: 'var(--accent)',
  PAPER_TRADING: 'var(--pos)',
  LIVE: 'var(--neg)',
  PAUSED: 'var(--warn)',
  RETIRED: 'var(--muted)',
}

export function useRegistry() {
  return useQuery({
    queryKey: registryKeys.all,
    queryFn: () => api<RegistryRow[]>('/api/v1/strategies'),
  })
}

export function useRegistryDetail(id: string | null) {
  return useQuery({
    queryKey: registryKeys.detail(id ?? ''),
    queryFn: () => api<RegistryDetail>(`/api/v1/strategies/${encodeURIComponent(id ?? '')}`),
    enabled: id !== null,
  })
}

/** Which paper engine runs a strategy; the backend sends it for every registered strategy. */
export type StrategyEngine = RegistryRow['engine']

export const ENGINE_LABEL: Record<StrategyEngine, string> = {
  runtime: 'Strategy runtime',
  'gold-petal': 'Gold Petal engine',
  'xau-replay': 'XAU/USD replay',
}
