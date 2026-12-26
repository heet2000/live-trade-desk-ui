import { useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'

export type User = Schemas['UserOut']
export type BacktestStatus = Schemas['BacktestStatus']
export type BacktestOut = Schemas['BacktestOut']
export type TradePage = Schemas['TradePage']
export type RiskOverview = Schemas['RiskOverview']
export type RiskLimitsIn = Schemas['RiskLimitsIn']
export type JournalPage = Schemas['JournalPage']
export type JournalTrade = Schemas['JournalTrade']
export type UserSettings = Schemas['UserSettings']
export type UserSettingsIn = Schemas['UserSettingsIn']
export type KillSwitchPreview = Schemas['KillSwitchPreview']
export type AccountOut = Schemas['AccountOut']
export type CandlesOut = Schemas['CandlesOut']

export const keys = {
  me: ['me'] as const,
  backtests: ['backtests'] as const,
  backtest: (id: string) => ['backtest', id] as const,
  trades: (id: string, offset: number, limit: number) => ['backtest-trades', id, offset, limit] as const,
  risk: ['risk'] as const,
  journal: (q: string) => ['journal', q] as const,
  settings: ['settings'] as const,
  killSwitch: ['kill-switch'] as const,
  account: ['account'] as const,
  candles: (tf: string, end: number | null) => ['candles', tf, end] as const,
}

export function useMe() {
  return useQuery({
    queryKey: keys.me,
    queryFn: () => api<User>('/api/auth/me'),
    retry: false,
    staleTime: 60_000,
  })
}

export function useBacktests() {
  return useQuery({ queryKey: keys.backtests, queryFn: () => api<BacktestStatus[]>('/api/backtests') })
}

export function useBacktest(id: string | null, live?: { status: string }) {
  return useQuery({
    queryKey: keys.backtest(id ?? ''),
    queryFn: () => api<BacktestOut>(`/api/backtests/${String(id)}`),
    enabled: id !== null,
    // Poll while running, as a fallback if the stream is not connected.
    refetchInterval: (q) => {
      const st = live?.status ?? q.state.data?.status
      return st === 'queued' || st === 'running' ? 2_000 : false
    },
  })
}

export function useBacktestTrades(id: string | null, offset: number, limit: number, ready: boolean) {
  return useQuery({
    queryKey: keys.trades(id ?? '', offset, limit),
    queryFn: () =>
      api<TradePage>(`/api/backtests/${String(id)}/trades?offset=${String(offset)}&limit=${String(limit)}`),
    enabled: id !== null && ready,
  })
}

export function useRisk() {
  return useQuery({
    queryKey: keys.risk,
    queryFn: () => api<RiskOverview>('/api/risk'),
    refetchInterval: 5_000,
  })
}

export function useJournal(query: string) {
  return useQuery({
    queryKey: keys.journal(query),
    queryFn: () => api<JournalPage>(`/api/journal/trades?${query}`),
    refetchInterval: 10_000,
  })
}

export function useSettings() {
  return useQuery({
    queryKey: keys.settings,
    queryFn: () => api<UserSettings>('/api/settings'),
    staleTime: 30_000,
  })
}

export function useAccount() {
  return useQuery({
    queryKey: keys.account,
    queryFn: () => api<AccountOut>('/api/paper/account'),
    refetchInterval: 5_000,
  })
}
