import { useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'

export type RegistryRow = Schemas['RegistryRow']
export type RegistryDetail = Schemas['RegistryDetail']
export type StateChange = Schemas['StateChange']
export type LifecycleState = RegistryRow['state']

export const registryKeys = {
  all: ['registry'] as const,
  detail: (id: string) => ['registry', id] as const,
  audit: (id: string) => ['registry', id, 'audit'] as const,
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

/** Label of a lifecycle state that may be missing or unknown (live data). */
export function stateLabel(state: string | null | undefined): string {
  if (!state) return '–'
  return state in STATE_LABEL ? STATE_LABEL[state as LifecycleState] : state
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

export function useAudit(id: string | null) {
  return useQuery({
    queryKey: registryKeys.audit(id ?? ''),
    queryFn: () => api<StateChange[]>(`/api/v1/strategies/${encodeURIComponent(id ?? '')}/audit`),
    enabled: id !== null,
  })
}

/** Which paper engine runs a strategy (contract section 2: every registered strategy carries one).
 * Until the backend sends the field, a strategy counts as a runtime strategy. */
export type StrategyEngine = 'runtime' | 'gold-petal' | 'xau-replay'

export function engineOf(r: object): StrategyEngine {
  const e = (r as { engine?: unknown }).engine
  return e === 'gold-petal' || e === 'xau-replay' ? e : 'runtime'
}

export const ENGINE_LABEL: Record<StrategyEngine, string> = {
  runtime: 'Strategy runtime',
  'gold-petal': 'Gold Petal engine',
  'xau-replay': 'XAU/USD replay',
}
