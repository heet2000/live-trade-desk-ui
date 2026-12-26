import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { useDesk } from '@desk/live-stream'
import type { LiveSnapshot } from '@desk/live-stream'
import { mockApi, renderPage } from '../../test/utils'
import { StrategiesHub } from './StrategiesHub'

const row = (strategyId: string, name: string, state: string, engine?: string) => ({
  strategyId,
  name,
  state,
  version: 1,
  instruments: ['FX:XAUUSD'],
  timeframe: '15m',
  codeModule: null,
  lastBacktest: null,
  updatedAt: '2026-12-20T10:00:00Z',
  ...(engine ? { engine } : {}),
})

/** Every strategy of every engine, registered in the backend: the one list the page shows. */
const routes = {
  'GET /api/v1/strategies': [
    row('xau-ema-trend-15m', 'EMA trend', 'PAPER_TRADING', 'runtime'),
    row('orb-draft', 'ORB draft', 'DRAFT'),
    row('gold-petal-plan-b', 'Gold Petal Plan B', 'PAPER_TRADING', 'gold-petal'),
    row('xau-gold-ab', 'Gold A+B', 'PAPER_TRADING', 'xau-replay'),
  ],
}

const live = {
  asOf: '',
  currency: 'INR',
  feed: { status: 'live', lastTickAt: null },
  strategiesRunning: 1,
  instruments: [
    {
      instrumentId: 'FX-XAUUSD',
      trades: [
        { tradeKey: 'a', strategyId: 'xau-ema-trend-15m' },
        { tradeKey: 'b', strategyId: 'xau-ema-trend-15m' },
        { tradeKey: 'c', strategyId: 'gold-petal-plan-b' },
      ],
    },
  ],
} as unknown as LiveSnapshot

beforeEach(() => {
  useDesk.getState().reset()
})

describe('Strategies', () => {
  it('shows only what the backend lists, with each engine and the open trades from Live trades', async () => {
    const calls = mockApi(routes)
    useDesk.getState().seedLive(live)
    renderPage(<StrategiesHub />, '/strategies')

    const ema = await screen.findByRole('row', { name: 'EMA trend, Paper trading' })
    expect(within(ema).getByRole('link', { name: 'EMA trend' })).toHaveAttribute(
      'href',
      '/strategies/xau-ema-trend-15m',
    )
    expect(within(ema).getByText('2')).toBeInTheDocument()
    expect(within(ema).getByText('Strategy runtime')).toBeInTheDocument()

    const petal = screen.getByRole('row', { name: /Gold Petal Plan B/ })
    expect(within(petal).getByRole('link')).toHaveAttribute('href', '/strategies/gold-petal-plan-b')
    expect(within(petal).getByText('Gold Petal engine')).toBeInTheDocument()
    expect(within(petal).getByText('1')).toBeInTheDocument()
    expect(
      within(screen.getByRole('row', { name: /Gold A\+B/ })).getByText('XAU/USD replay'),
    ).toBeInTheDocument()
    // without the field a strategy counts as a runtime strategy
    expect(
      within(screen.getByRole('row', { name: /ORB draft/ })).getByText('Strategy runtime'),
    ).toBeInTheDocument()

    expect(screen.getAllByRole('row')).toHaveLength(5)
    expect(calls.map((c) => c.url)).toEqual(['/api/v1/strategies'])
    // strategies are registered in the backend only
    expect(screen.queryByRole('link', { name: /New strategy/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /Import/ })).toBeNull()
  })

  it('shows a dash, not zero, while Live trades is not available', async () => {
    mockApi(routes)
    renderPage(<StrategiesHub />, '/strategies')
    const ema = await screen.findByRole('row', { name: 'EMA trend, Paper trading' })
    expect(within(ema).getByText('–')).toBeInTheDocument()
  })

  it('filters by state and by search', async () => {
    mockApi(routes)
    const user = userEvent.setup()
    renderPage(<StrategiesHub />, '/strategies')
    await screen.findByRole('row', { name: /ORB draft/ })

    await user.click(
      within(screen.getByRole('group', { name: 'Filter by state' })).getByRole('button', { name: /Draft/ }),
    )
    expect(screen.getByRole('row', { name: /ORB draft/ })).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /EMA trend, Paper/ })).not.toBeInTheDocument()

    await user.click(
      within(screen.getByRole('group', { name: 'Filter by state' })).getByRole('button', { name: /All/ }),
    )
    await user.type(screen.getByRole('searchbox', { name: 'Search strategies' }), 'petal')
    expect(screen.getByRole('row', { name: /Gold Petal Plan B/ })).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /ORB draft/ })).not.toBeInTheDocument()

    await user.clear(screen.getByRole('searchbox', { name: 'Search strategies' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search strategies' }), 'zzz')
    expect(screen.getByText('No strategy matches.')).toBeInTheDocument()
  })
})
