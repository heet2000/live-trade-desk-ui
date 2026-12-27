import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'

export type BrokerAccount = Schemas['BrokerAccountOut']
export type BrokerAccountIn = Schemas['BrokerAccountIn']
export type BrokerCheck = Schemas['BrokerCheckOut']
export type DayReplay = Schemas['DayReplayOut']

const keys = { accounts: ['broker', 'accounts'] as const }

export function useBrokerAccounts() {
  return useQuery({ queryKey: keys.accounts, queryFn: () => api<BrokerAccount[]>('/api/v1/broker-accounts') })
}

function useRefresh() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['broker'] })
}

export function useAddAccount() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (body: BrokerAccountIn) =>
      api<BrokerAccount>('/api/v1/broker-accounts', { method: 'POST', json: body }),
    onSuccess: refresh,
  })
}

export function useDeleteAccount() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) =>
      api<null>(`/api/v1/broker-accounts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: refresh,
  })
}

export function useCheckAccount() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) =>
      api<BrokerCheck>(`/api/v1/broker-accounts/${encodeURIComponent(id)}/check`, { method: 'POST' }),
    onSuccess: refresh,
  })
}

export function useTestDay() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({ id, strategyId }: { id: string; strategyId: string }) =>
      api<DayReplay>(`/api/v1/broker-accounts/${encodeURIComponent(id)}/test-day`, {
        method: 'POST',
        json: { strategyId, day: null },
      }),
    onSuccess: refresh,
  })
}

/** The request body, or what is wrong with the form. */
export function toAccount(f: {
  label: string
  broker: string
  mode: 'test' | 'live'
  staticIp: string
  algoId: string
  apiKey: string
  apiSecret: string
}): BrokerAccountIn | string {
  if (!f.label.trim()) return 'give the account a name'
  if (f.broker === 'sandbox' && f.mode === 'live') return 'the sandbox is a test environment'
  if (f.mode === 'live' && (!f.staticIp.trim() || !f.algoId.trim()))
    return 'a live account needs its static IP and algo ID'
  return {
    label: f.label.trim(),
    broker: f.broker,
    mode: f.mode,
    staticIp: f.staticIp.trim() || null,
    algoId: f.algoId.trim() || null,
    apiKey: f.apiKey || null,
    apiSecret: f.apiSecret || null,
  }
}
