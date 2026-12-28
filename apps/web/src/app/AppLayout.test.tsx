import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useDesk } from '@desk/live-stream'
import { snapshot } from '../test/liveData'
import { PLAN_B } from '../test/strategyData'
import { mockApi } from '../test/mockPage'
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
  it('links every page', async () => {
    mockApi({ 'GET /api/auth/me': account, 'GET /api/v1/live': snapshot() })
    open('/')
    const rail = await screen.findByRole('navigation', { name: 'Pages' })
    const pages = within(rail).getAllByRole('link')
    expect(pages.map((link) => link.getAttribute('href'))).toEqual([
      '/',
      '/strategies',
      '/pnl',
      '/desk',
      '/settings',
    ])
    expect(within(rail).getByRole('link', { name: 'Live' })).toHaveAttribute('aria-current', 'page')
  })

  it.each(['/', '/strategies', '/pnl', '/desk', '/settings'])(
    'has the kill switch and the word Paper on %s',
    async (url) => {
      mockApi({ 'GET /api/auth/me': account, 'GET /api/v1/live': snapshot(), 'GET /api/v1/strategies': [] })
      open(url)
      expect(await screen.findByRole('button', { name: 'Kill switch' })).toBeInTheDocument()
      expect(screen.getByText('Paper')).toBeInTheDocument()
    },
  )

  it('has no theme button: the theme is in Settings only', async () => {
    mockApi({ 'GET /api/auth/me': account })
    open('/')
    const rail = await screen.findByRole('navigation', { name: 'Pages' })
    expect(within(rail).queryByText(/theme/i)).toBeNull()
    expect(within(rail).queryByRole('button')).toBeNull()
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

describe('connection notice', () => {
  const routes = { 'GET /api/auth/me': account, 'GET /api/v1/strategies': [PLAN_B] }

  it('says on every page that the engine does not run, and goes when it is back', async () => {
    mockApi(routes)
    open('/strategies')
    await screen.findByRole('heading', { level: 1, name: 'Strategies' })
    expect(screen.queryByText(/engine is not running/)).toBeNull()
    act(() => {
      useDesk.setState({
        status: 'live',
        live: snapshot([], { feed: { status: 'offline', lastTickAt: null } }),
      })
    })
    expect(await screen.findByText(/^The trading engine is not running/)).toBeInTheDocument()
    act(() => {
      useDesk.setState({ live: snapshot([]) })
    })
    expect(screen.queryByText(/engine is not running/)).toBeNull()
  })

  it('says that the connection is lost, and connects again on a click', async () => {
    const opened = vi.fn()
    vi.stubGlobal(
      'WebSocket',
      class extends QuietSocket {
        constructor() {
          super()
          opened()
        }
      },
    )
    mockApi(routes)
    open('/strategies')
    await screen.findByRole('heading', { level: 1, name: 'Strategies' })
    act(() => {
      useDesk.setState({ status: 'reconnecting' })
    })
    expect(await screen.findByText('Trying again…')).toBeInTheDocument()
    const before = opened.mock.calls.length
    await userEvent.click(screen.getByRole('button', { name: 'Reconnect now' }))
    expect(opened.mock.calls.length).toBe(before + 1)
  })
})

describe('old addresses', () => {
  it.each([
    ['/terminal', '/', 'Live paper trades'],
    ['/registry', '/strategies', 'Strategies'],
    ['/gold-petal', '/strategies', 'Strategies'],
    ['/s/gold-petal-plan-b', '/strategies/gold-petal-plan-b', 'Gold Petal Plan B rules'],
    ['/strategies/gold-petal-plan-b/engine', '/strategies/gold-petal-plan-b', 'Gold Petal Plan B rules'],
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
