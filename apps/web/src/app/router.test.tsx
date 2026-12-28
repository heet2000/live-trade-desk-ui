import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { mockApi } from '../test/mockPage'
import { createRoutes } from './router'

const account = { id: 1, email: 'demo@example.test', display_name: 'Demo' }

function open(url: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={createMemoryRouter(createRoutes(), { initialEntries: [url] })} />
    </QueryClientProvider>,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

it('a second router still opens the Strategies page', async () => {
  mockApi({ 'GET /api/auth/me': account, 'GET /api/v1/strategies': [] })
  const first = open('/strategies')
  expect(await screen.findByRole('heading', { name: 'Strategies' })).toBeInTheDocument()
  first.unmount()
  open('/strategies')
  expect(await screen.findByRole('heading', { name: 'Strategies' })).toBeInTheDocument()
})

it('opening a lazy page by its address shows a loading block first, with no router warning', async () => {
  const warn = vi.spyOn(console, 'warn')
  const error = vi.spyOn(console, 'error')
  mockApi({ 'GET /api/auth/me': account, 'GET /api/v1/strategies': [] })
  open('/strategies')
  expect(screen.getByLabelText('Loading')).toBeInTheDocument()
  expect(await screen.findByRole('heading', { name: 'Strategies' })).toBeInTheDocument()
  expect([...warn.mock.calls, ...error.mock.calls]).toEqual([])
})
