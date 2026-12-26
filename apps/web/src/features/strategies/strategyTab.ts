import { useQuery } from '@tanstack/react-query'

import { api } from '@desk/api-client'
import { useDesk } from '@desk/live-stream'
import type { JournalEntryView, StrategyTabSnapshot } from '@desk/live-stream'

export const strategyKeys = {
  tab: (id: string, tf: string | null) => ['strategy', 'tab', id, tf ?? 'default'] as const,
}

export function useStrategyTab(strategyId: string, timeframe: string | null) {
  return useQuery({
    queryKey: strategyKeys.tab(strategyId, timeframe),
    queryFn: async () => {
      const q = timeframe ? `?timeframe=${timeframe}` : ''
      const tab = await api<StrategyTabSnapshot>(
        `/api/v1/bff/strategies/${encodeURIComponent(strategyId)}/tab${q}`,
      )
      useDesk.getState().seedTab(tab)
      return tab
    },
    staleTime: 10_000,
    placeholderData: (prev) => prev, // switching timeframe keeps the panels; the chart reloads from the stream
  })
}

/**
 * Today's closed trades of one strategy (replay day), newest first. Refetched when a new exit reaches the
 * chart, so the list follows the market without reloading the whole tab.
 */
export function useTodayTrades(strategyId: string, day: string, exits: number, initial: JournalEntryView[]) {
  const q = useQuery({
    queryKey: ['desk', 'today', strategyId, day, exits],
    queryFn: () =>
      api<JournalEntryView[]>(
        `/api/v1/journal/entries?strategyId=${encodeURIComponent(strategyId)}&from=${day}&limit=200`,
      ),
    placeholderData: (prev) => prev,
    enabled: exits > 0,
    refetchInterval: 15_000, // the journal is written just after the exit; pick up a late entry
  })
  return q.data ?? initial.slice().reverse()
}

export const strategyChannels = (id: string, timeframe: string) => [
  `strategy:${id}:pnl`,
  `strategy:${id}:positions`,
  `strategy:${id}:levels`,
  `strategy:${id}:orders`,
  `strategy:${id}:signals`,
  `strategy:${id}:trades`,
  `strategy:${id}:bars:${timeframe}`,
]

export const STATE_DOT: Record<string, string> = {
  PAPER_TRADING: 'paper',
  LIVE: 'live',
  PAUSED: 'paused',
}
