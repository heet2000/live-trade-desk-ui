import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useDesk } from '@desk/live-stream'
import { snapshot } from '../test/liveData'
import { detailOf, ROWS } from '../test/strategyData'
import { mockApi } from '../test/utils'
import { createRoutes } from './router'

/** A WebSocket that never connects: the rail and the pages must work without frames. */
class QuietSocket {
  static readonly OPEN = 1
  readyState = 0
  binaryType = 'blob'
  onopen = null
  onclose = null
  onmessage = null
  onerror = null
  send = () => undefined
  close = () => undefined
  addEventListener = () => undefined
  removeEventListener = () => undefined
}

const me = { id: 1, email: 'demo@example.test', display_name: 'Demo' }

function open(url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(createRoutes(), { initialEntries: [url] })
  render(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

beforeEach(() => {
  localStorage.clear()
  useDesk.getState().reset()
  vi.stubGlobal('WebSocket', QuietSocket)
})

describe('left rail', () => {
  it('links every page, counts open trades on Live, says Paper', async () => {
    mockApi({ 'GET /api/auth/me': me, 'GET /api/v1/live': snapshot() })
    open('/')
    const rail = await screen.findByRole('navigation', { name: 'Pages' })
    for (const name of ['Strategies', 'Backtests', 'Journal', 'Markets', 'Risk', 'Settings'])
      expect(within(rail).getByRole('link', { name })).toBeInTheDocument()
    expect(within(rail).getByRole('link', { name: /^Live paper trade/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(await within(rail).findByLabelText('1 open trades')).toBeInTheDocument()
    expect(within(rail).getByText('Paper')).toBeInTheDocument()
    expect(within(rail).getByRole('button', { name: /Kill switch/ })).toBeInTheDocument()
  })

  it('switches the theme from the rail', async () => {
    mockApi({ 'GET /api/auth/me': me })
    const user = userEvent.setup()
    open('/')
    await user.click(await screen.findByRole('button', { name: /^Theme, now/ }))
    await user.click(screen.getByRole('menuitemradio', { name: 'Dark' }))
    expect(screen.getByRole('button', { name: 'Theme, now dark' })).toBeInTheDocument()
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('sends you to sign in when the session is gone', async () => {
    mockApi({})
    const router = open('/')
    await vi.waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
  })
})

describe('old addresses', () => {
  it.each([
    ['/terminal', '/', 'Live paper trades'],
    ['/registry', '/strategies', 'Strategies'],
    ['/gold-petal', '/strategies', 'Strategies'],
    ['/instruments', '/markets', 'Instruments'],
    ['/s/xau-ema-trend-15m', '/strategies/xau-ema-trend-15m', 'XAU/USD EMA trend, 15 minutes (demo)'],
    ['/strategies/gold-petal-plan-b/engine', '/strategies/gold-petal-plan-b', 'Gold Petal Plan B'],
    [
      '/strategies/gold-dual-regime/backtests/1',
      '/strategies/gold-dual-regime',
      'Gold A+B (session breakout + trend)',
    ],
    ['/no-such-page', '/', 'Live paper trades'],
  ])('%s goes to %s and shows its page', async (from, to, heading) => {
    mockApi({
      'GET /api/auth/me': me,
      'GET /api/v1/strategies': ROWS,
      ...Object.fromEntries(
        ROWS.map((r) => [`GET /api/v1/strategies/${r.strategyId}`, detailOf(r.strategyId)]),
      ),
    })
    const router = open(from)
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(to)
  })
})
