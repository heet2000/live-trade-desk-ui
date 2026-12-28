import { useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'

export type StrategyPnl = Schemas['StrategyPnl']
export type PnlDay = Schemas['PnlDay']

/** The result of one strategy by day and month (contract: docs/api/backend-contract.md, section 2). A trade can close
 * at any moment while the market is open, so the page asks again every half minute. */
export function useStrategyPnl(id: string | undefined) {
  return useQuery({
    queryKey: ['pnl', id],
    queryFn: () => api<StrategyPnl>(`/api/v1/strategies/${encodeURIComponent(id ?? '')}/pnl`),
    enabled: id !== undefined,
    refetchInterval: 30_000,
  })
}
