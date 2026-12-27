import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { mockApi } from '../test/utils'
import { useBacktest, useBacktestTrades, useJournal } from './queries'

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  )
}

afterEach(() => {
  vi.useRealTimers()
})

describe('shared queries', () => {
  it('a backtest is polled every 2 s while it runs, and no longer once it is done', async () => {
    let n = 0
    const calls = mockApi({
      'GET /api/backtests/b1': () => ({ id: 'b1', status: ++n < 2 ? 'running' : 'done' }),
    })
    const { result } = renderHook(() => useBacktest('b1'), { wrapper: wrapper() })
    await waitFor(() => {
      expect(result.current.data?.status).toBe('running')
    })
    await waitFor(
      () => {
        expect(result.current.data?.status).toBe('done')
      },
      { timeout: 3_000 },
    )
    const seen = calls.length
    await new Promise((r) => setTimeout(r, 2_200))
    expect(calls).toHaveLength(seen)
  })

  it('the stream status decides polling when it is given', async () => {
    const calls = mockApi({ 'GET /api/backtests/b2': { id: 'b2', status: 'running' } })
    const { result } = renderHook(() => useBacktest('b2', { status: 'done' }), { wrapper: wrapper() })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    await new Promise((r) => setTimeout(r, 2_200))
    expect(calls).toHaveLength(1)
  })

  it('no backtest chosen, or its trades not ready: nothing is fetched', async () => {
    const calls = mockApi({})
    renderHook(
      () => [useBacktest(null), useBacktestTrades('b1', 0, 50, false), useBacktestTrades(null, 0, 50, true)],
      {
        wrapper: wrapper(),
      },
    )
    await new Promise((r) => setTimeout(r, 50))
    expect(calls).toHaveLength(0)
  })

  it('asks for a page of trades and the journal with the given query', async () => {
    const calls = mockApi({
      'GET /api/backtests/b1/trades': { items: [], total: 0 },
      'GET /api/journal/trades': { items: [], total: 0 },
    })
    const { result } = renderHook(() => [useBacktestTrades('b1', 50, 25, true), useJournal('limit=10')], {
      wrapper: wrapper(),
    })
    await waitFor(() => {
      expect(result.current.every((q) => q.isSuccess)).toBe(true)
    })
    expect(calls.map((c) => c.url).sort()).toEqual([
      '/api/backtests/b1/trades?offset=50&limit=25',
      '/api/journal/trades?limit=10',
    ])
  })
})
