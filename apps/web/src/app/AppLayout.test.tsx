import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useDesk } from '@desk/live-stream'
import { snapshot } from '../test/liveData'
import { PLAN_B } from '../test/strategyData'
import { mockApi } from '../test/utils'
import { useUi } from '../lib/ui'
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

const account = { id: 1, email: 'demo@example.test', display_name: 'Demo' }

function open(url: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(createRoutes(), { initialEntries: [url] })
  render(
    <QueryClientProvider client={queryClient}>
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
    mockApi({ 'GET /api/auth/me': account, 'GET /api/v1/live': snapshot() })
    open('/')
    const rail = await screen.findByRole('navigation', { name: 'Pages' })
    const pages = within(rail).getAllByRole('link')
    expect(pages.map((link) => link.getAttribute('href'))).toEqual(['/', '/strategies', '/pnl', '/settings'])
    expect(within(rail).getByRole('link', { name: /^Live paper trade/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(await within(rail).findByLabelText('1 open trades')).toBeInTheDocument()
    expect(within(rail).getByText('Paper')).toBeInTheDocument()
    expect(within(rail).getByRole('button', { name: /Kill switch/ })).toBeInTheDocument()
  })

  it('switches the theme from the rail', async () => {
    mockApi({ 'GET /api/auth/me': account })
    const user = userEvent.setup()
    open('/')
    await user.click(await screen.findByRole('button', { name: /^Theme, now/ }))
    await user.click(screen.getByRole('menuitemradio', { name: 'Dark' }))
    expect(screen.getByRole('button', { name: 'Theme, now dark' })).toBeInTheDocument()
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('saves the theme picked in the rail with the other settings', async () => {
    const saved = {
      display: { timezone: 'UTC', theme: 'system' },
      alerts: { telegram: true, telegram_fills: true, telegram_stops: true, telegram_limits: false },
    }
    const calls = mockApi({
      'GET /api/auth/me': account,
      'GET /api/settings': saved,
      'PUT /api/settings': { ...saved, display: { timezone: 'UTC', theme: 'light' } },
    })
    const user = userEvent.setup()
    open('/')
    await vi.waitFor(() => {
      expect(useUi.getState().timeZone).toBe('UTC')
    })
    await user.click(await screen.findByRole('button', { name: /^Theme, now/ }))
    await user.click(screen.getByRole('menuitemradio', { name: 'Light' }))
    expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({
      display: { timezone: 'UTC', theme: 'light' },
      alerts: saved.alerts,
    })
  })

  it('opens one WebSocket', async () => {
    const opened: string[] = []
    vi.stubGlobal(
      'WebSocket',
      class extends QuietSocket {
        constructor(url: string) {
          super()
          opened.push(new URL(url).pathname)
        }
      },
    )
    mockApi({ 'GET /api/auth/me': account })
    open('/')
    await screen.findByRole('navigation', { name: 'Pages' })
    await vi.waitFor(() => {
      expect(opened).toEqual(['/api/v1/ws'])
    })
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
    ['/s/gold-petal-plan-b', '/strategies/gold-petal-plan-b', 'Gold Petal Plan B'],
    ['/strategies/gold-petal-plan-b/engine', '/strategies/gold-petal-plan-b', 'Gold Petal Plan B'],
    ['/s/gold-dual-regime', '/strategies/gold-dual-regime', 'No such strategy'],
    ['/backtests', '/', 'Live paper trades'],
    ['/journal/gold', '/', 'Live paper trades'],
    ['/markets', '/', 'Live paper trades'],
    ['/instruments', '/', 'Live paper trades'],
    ['/risk', '/', 'Live paper trades'],
    ['/no-such-page', '/', 'Live paper trades'],
  ])('%s goes to %s and shows its page', async (from, target, heading) => {
    mockApi({
      'GET /api/auth/me': account,
      'GET /api/v1/strategies': [PLAN_B],
      'GET /api/v1/strategies/gold-petal-plan-b': PLAN_B,
    })
    const router = open(from)
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(target)
  })
})
