import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'

export type Risk = Schemas['RiskOut']
type RiskChange = Schemas['RiskIn']

const PATH = '/api/v1/risk'
const KEY = ['risk'] as const

/** Limits of the whole paper account (contract: docs/api/backend-contract.md, section 9). */
export function useRisk() {
  return useQuery({ queryKey: KEY, queryFn: () => api<Risk>(PATH), refetchInterval: 30_000 })
}

export function useSaveRisk() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (change: RiskChange) => api<Risk>(PATH, { method: 'PUT', json: change }),
    onSuccess: (risk) => {
      queryClient.setQueryData(KEY, risk)
    },
  })
}

export type LimitName = 'dailyLossPercent' | 'maxDrawdownPercent' | 'maxOpenTrades' | 'trendRiskPercent'

export const LIMITS: { name: LimitName; label: string; unit: string; note: string; whole?: boolean }[] = [
  {
    name: 'dailyLossPercent',
    label: 'Daily loss limit',
    unit: '%',
    note: 'No new trades today once the account is down this much.',
  },
  {
    name: 'maxDrawdownPercent',
    label: 'Drawdown limit',
    unit: '%',
    note: 'No new trades this far below the highest value.',
  },
  {
    name: 'maxOpenTrades',
    label: 'Most open trades',
    unit: 'trades',
    note: 'Counted over all rules together.',
    whole: true,
  },
  {
    name: 'trendRiskPercent',
    label: 'Most a trend trade may lose',
    unit: '%',
    note: 'Of the balance, at its stop.',
  },
]

/** The number in a field; null: empty, so the limit is off; undefined: not a number the backend takes. */
export function limitOf(text: string, whole = false): number | null | undefined {
  const typed = text.trim().replace(',', '.')
  if (!typed) return null
  const value = Number(typed)
  const fits = value > 0 && value <= 100 && (!whole || Number.isInteger(value))
  return fits ? value : undefined
}
