import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useDesk } from '@desk/live-stream'
import { snapshot } from '../features/live/testData'
import { mockApi } from '../test/utils'
import { routes } from './router'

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
  const router = createMemoryRouter(routes, { initialEntries: [url] })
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
    expect(within(rail).getByRole('link', { name: /Live/ })).toHaveAttribute('aria-current', 'page')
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

describe("the old frontend's addresses", () => {
  it.each([
    ['/terminal', '/'],
    ['/registry', '/strategies'],
    ['/gold-petal', '/strategies'],
    ['/instruments', '/markets'],
    ['/s/xau-ema-trend-15m', '/strategies/xau-ema-trend-15m/chart'],
    ['/no-such-page', '/'],
  ])('%s goes to %s', async (from, to) => {
    mockApi({ 'GET /api/auth/me': me })
    const router = open(from)
    await vi.waitFor(() => {
      expect(router.state.location.pathname).toBe(to)
    })
  })
})
