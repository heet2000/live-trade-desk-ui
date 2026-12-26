import { useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'
import type { LifecycleState } from '../../shared/registry'

export type GateReport = Schemas['GateReport']
export type GateResult = Schemas['GateResultOut']
export type Approval = Schemas['ApprovalOut']
export type AlertRow = Schemas['AlertOut']

const base = (sid: string) => `/api/v1/strategies/${encodeURIComponent(sid)}`

export const lifecycleKeys = {
  gates: (sid: string) => ['lifecycle', sid, 'gates'] as const,
  alerts: (sid: string) => ['lifecycle', sid, 'alerts'] as const,
}

export function useGates(sid: string) {
  return useQuery({
    queryKey: lifecycleKeys.gates(sid),
    queryFn: () => api<GateReport>(`${base(sid)}/gates`),
  })
}

export function useStrategyAlerts(sid: string) {
  return useQuery({
    queryKey: lifecycleKeys.alerts(sid),
    queryFn: () => api<AlertRow[]>(`/api/v1/alerts?strategyId=${encodeURIComponent(sid)}&limit=20`),
  })
}

export const STEPS: LifecycleState[] = [
  'DRAFT',
  'SPEC_CONFIRMED',
  'BACKTESTED',
  'APPROVED',
  'PAPER_TRADING',
  'LIVE',
]

/** Index of the current step; a paused strategy sits on the step it was paused from. */
export function stepIndex(state: LifecycleState, pausedFrom: LifecycleState | null | undefined): number {
  const s = state === 'PAUSED' ? (pausedFrom ?? 'PAPER_TRADING') : state
  return STEPS.indexOf(s)
}
