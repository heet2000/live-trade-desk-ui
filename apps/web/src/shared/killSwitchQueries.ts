import { useMutation, useQueryClient } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'
import { registryKeys } from './registry'

/** Stop and start every strategy (contract: docs/api/backend-contract.md, section 3). A new key per action, so a retry
 * after a timeout does nothing twice. */
const post = <Answer>(path: string, json?: unknown) =>
  api<Answer>(`/api/v1/live/${path}`, {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    ...(json === undefined ? {} : { json }),
  })

/** The state of a strategy changes with both: every page that shows it asks again. */
function useStateAgain() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: registryKeys.all })
}

/** Nothing new opens until a person starts trading again. */
export const useStopTrading = () =>
  useMutation({
    onSuccess: useStateAgain(),
    mutationFn: (closeTrades: boolean) =>
      post<Schemas['LiveAccepted']>('kill-switch', { confirm: 'STOP', closeTrades, untilResumed: true }),
  })

export const useStartAgain = () =>
  useMutation({
    onSuccess: useStateAgain(),
    mutationFn: () => post<Schemas['LiveResumed']>('resume'),
  })
