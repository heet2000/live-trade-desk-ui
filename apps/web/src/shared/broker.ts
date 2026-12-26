import { useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'

export type BrokerStatus = Schemas['BrokerStatus']

/** Is LIVE on, which broker adapters are installed (Phase 10 plug-in point). */
export function useBrokerStatus() {
  return useQuery({
    queryKey: ['broker', 'status'],
    queryFn: () => api<BrokerStatus>('/api/v1/broker/status'),
    refetchInterval: 30_000,
    staleTime: 10_000,
  })
}
