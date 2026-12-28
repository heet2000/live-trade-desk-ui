import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'

export type FyersStatus = Schemas['FyersStatus']
type FyersConfigIn = Schemas['FyersConfigIn']
export type FyersDataset = Schemas['FyersDataset']
type FyersDatasets = Schemas['FyersDatasets']
type FyersSyncRun = Schemas['FyersSyncRun']

const KEY = ['fyers'] as const
export const isSyncing = (run: FyersSyncRun | null | undefined) =>
  run?.status === 'queued' || run?.status === 'running'

export function useFyers() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api<FyersStatus>('/api/v1/fyers'),
    refetchInterval: (query) => (isSyncing(query.state.data?.sync) ? 2000 : false),
  })
}

function useSet() {
  const queryClient = useQueryClient()
  return (settings: FyersStatus) => {
    queryClient.setQueryData(KEY, settings)
  }
}

export function useSaveFyers() {
  const set = useSet()
  return useMutation({
    mutationFn: (body: FyersConfigIn) =>
      api<FyersStatus>('/api/v1/fyers/config', { method: 'PUT', json: body }),
    onSuccess: set,
  })
}

/** Opens the broker's login page, which sends the browser back to the callback, which returns to Settings. */
export function useFyersLogin() {
  return useMutation({
    mutationFn: () => api<{ url: string }>('/api/v1/fyers/login', { method: 'POST' }),
    onSuccess: ({ url }) => {
      window.location.assign(url)
    },
  })
}

export function usePasteCode() {
  const set = useSet()
  return useMutation({
    mutationFn: (code: string) => api<FyersStatus>('/api/v1/fyers/token', { method: 'POST', json: { code } }),
    onSuccess: set,
  })
}

export function useFyersLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api<null>('/api/v1/fyers/token', { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

/** The redirect address to register in the broker's app: this desk's callback. */
export function defaultRedirect(origin: string): string {
  return `${origin}/api/v1/fyers/callback`
}

/** What is in the data folder; refreshed while a sync runs. */
export function useFyersDatasets(running: boolean) {
  return useQuery({
    queryKey: [...KEY, 'datasets'],
    queryFn: () => api<FyersDatasets>('/api/v1/fyers/datasets'),
    refetchInterval: running ? 10_000 : false,
  })
}

export function useSyncOptions() {
  const set = useSet()
  return useMutation({
    mutationFn: (body: { autoSync: boolean; includeNifty500: boolean }) =>
      api<FyersStatus>('/api/v1/fyers/sync-options', { method: 'PUT', json: body }),
    onSuccess: set,
  })
}

export function useSyncNow() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api<FyersSyncRun>('/api/v1/fyers/sync', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}
