import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { expect, it } from 'vitest'

import { mockApi } from '../test/utils'
import { createRoutes } from './router'

const me = { id: 1, email: 'demo@example.test', display_name: 'Demo' }

function open(url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <RouterProvider router={createMemoryRouter(createRoutes(), { initialEntries: [url] })} />
    </QueryClientProvider>,
  )
}

it('a second router still opens the Strategies page', async () => {
  mockApi({ 'GET /api/auth/me': me, 'GET /api/v1/strategies': [] })
  const first = open('/strategies')
  expect(await screen.findByRole('heading', { name: 'Strategies' })).toBeInTheDocument()
  first.unmount()
  open('/strategies')
  expect(await screen.findByRole('heading', { name: 'Strategies' })).toBeInTheDocument()
})
