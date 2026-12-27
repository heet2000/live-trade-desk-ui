import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { vi } from 'vitest'

type Handler = (url: string, init: RequestInit | undefined) => unknown

/** A non-200 answer for mockApi, e.g. reply(409, { detail: { code: 'STOP_WRONG_SIDE', message: '…' } }). */
export class Reply {
  readonly status: number
  readonly body: unknown
  constructor(status: number, body: unknown) {
    this.status = status
    this.body = body
  }
}
export const reply = (status: number, body: unknown) => new Reply(status, body)

/** Stub fetch with a map of "METHOD /path" -> JSON body (or a function returning one). */
export function mockApi(routes: Record<string, unknown>) {
  const calls: { method: string; url: string; body: unknown; headers: Headers }[] = []
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = url.split('?')[0] ?? url
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    calls.push({ method, url, body, headers: new Headers(init?.headers) })
    const key = `${method} ${path}`
    if (!(key in routes))
      return Promise.resolve(new Response(JSON.stringify({ detail: 'not found' }), { status: 404 }))
    const answer = routes[key]
    const value = typeof answer === 'function' ? (answer as Handler)(url, init) : answer
    if (value instanceof Reply)
      return Promise.resolve(
        new Response(JSON.stringify(value.body), {
          status: value.status,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    return Promise.resolve(
      new Response(JSON.stringify(value), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    )
  })
  vi.stubGlobal('fetch', fetchMock)
  return calls
}

export function renderPage(element: ReactElement, path = '/', url = path) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(
    [
      { path, element },
      { path: '*', element: <div>other page</div> },
    ],
    { initialEntries: [url] },
  )
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  }
}
