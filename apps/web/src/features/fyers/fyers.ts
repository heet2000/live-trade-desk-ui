import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'

export type FyersStatus = Schemas['FyersStatus']
export type FyersJob = Schemas['FyersJob']
export type FyersConfigIn = Schemas['FyersConfigIn']
export type FyersDatasets = Schemas['FyersDatasets']
export type FyersSyncRun = Schemas['FyersSyncRun']

const KEY = ['fyers'] as const
const active = (jobs: FyersJob[] | undefined) =>
  (jobs ?? []).some((j) => j.status === 'queued' || j.status === 'running')

const syncing = (run: FyersSyncRun | null | undefined) =>
  run?.status === 'queued' || run?.status === 'running'

export function useFyers() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api<FyersStatus>('/api/v1/fyers'),
    refetchInterval: (q) => (active(q.state.data?.jobs) || syncing(q.state.data?.sync) ? 2000 : false),
  })
}

function useSet() {
  const qc = useQueryClient()
  return (s: FyersStatus) => {
    qc.setQueryData(KEY, s)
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

/** Opens the FYERS login page; FYERS sends the browser back to the callback, which returns to Settings. */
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
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api<null>('/api/v1/fyers/token', { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useFyersImport() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { instrumentId: string; symbol?: string; from?: string; to?: string }) =>
      api<FyersJob>('/api/v1/fyers/imports', { method: 'POST', json: body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

/** The redirect address to register in the FYERS app: this desk's callback. */
export function defaultRedirect(origin: string): string {
  return `${origin}/api/v1/fyers/callback`
}

/** yyyy-mm-dd of a date `days` before `today` (India time is close enough for a form default). */
export function daysBefore(today: Date, days: number): string {
  const d = new Date(today.getTime() - days * 86_400_000)
  return d.toISOString().slice(0, 10)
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
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api<FyersSyncRun>('/api/v1/fyers/sync', { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}
