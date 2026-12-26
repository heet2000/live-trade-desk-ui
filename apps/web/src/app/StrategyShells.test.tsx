import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'

import { mockApi } from '../test/utils'
import { StrategyShell } from './StrategyShells'

const detail = (engine?: string) => ({
  strategyId: 'gold-petal-plan-b',
  name: 'Gold Petal Plan B',
  state: 'PAPER_TRADING',
  instruments: ['MCX:GOLDPETAL'],
  timeframe: '1m',
  ...(engine ? { engine } : {}),
})

function open(url: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/strategies/:strategyId',
        Component: StrategyShell,
        children: [
          { index: true, element: <p>index page</p> },
          { path: '*', element: <p>sub page</p> },
        ],
      },
    ],
    { initialEntries: [url] },
  )
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

describe('a strategy page', () => {
  it('one h1, the state and engine in words, and the sub-tabs', async () => {
    mockApi({ 'GET /api/v1/strategies/gold-petal-plan-b': detail() })
    open('/strategies/gold-petal-plan-b/chart')
    expect(await screen.findByRole('heading', { level: 1, name: 'Gold Petal Plan B' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByText('Paper trading')).toBeInTheDocument()
    expect(screen.getByText(/Strategy runtime/)).toBeInTheDocument()
    const tabs = screen.getByRole('navigation', { name: 'Strategy sections' })
    expect(within(tabs).getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'href',
      '/strategies/gold-petal-plan-b',
    )
    expect(within(tabs).getByRole('link', { name: 'Live chart' })).toHaveAttribute('aria-current', 'page')
    expect(within(tabs).getByRole('link', { name: 'Lifecycle and gates' })).toBeInTheDocument()
    expect(within(tabs).getByRole('link', { name: 'Backtests' })).toBeInTheDocument()
    expect(screen.getByText('sub page')).toBeInTheDocument()
  })

  it.each([
    ['gold-petal', 'Engine', '/strategies/gold-petal-plan-b/engine', 'Gold Petal engine'],
    ['xau-replay', 'Dashboard', '/strategies/gold-petal-plan-b/dashboard', 'XAU/USD replay'],
  ])('a %s strategy gets its engine page as a tab', async (engine, tab, href, label) => {
    mockApi({ 'GET /api/v1/strategies/gold-petal-plan-b': detail(engine) })
    open('/strategies/gold-petal-plan-b')
    expect(await screen.findByText(new RegExp(label))).toBeInTheDocument()
    const tabs = screen.getByRole('navigation', { name: 'Strategy sections' })
    expect(within(tabs).getByRole('link', { name: tab })).toHaveAttribute('href', href)
    expect(within(tabs).queryByRole('link', { name: 'Live chart' })).toBeNull()
    expect(screen.getByText('index page')).toBeInTheDocument()
  })
})
