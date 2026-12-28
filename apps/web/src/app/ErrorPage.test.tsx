import { render, screen } from '@testing-library/react'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { ErrorPage } from './ErrorPage'
import { createRoutes } from './router'

const Broken = () => {
  throw new Error('price is undefined')
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined) // React reports the error too
})
afterEach(() => {
  vi.restoreAllMocks()
})

it('a page that breaks shows what to do, and leaves the rest of the desk in place', async () => {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <>
            <nav>rail</nav>
            <Outlet />
          </>
        ),
        children: [{ ErrorBoundary: ErrorPage, children: [{ path: 'pnl', Component: Broken }] }],
      },
    ],
    { initialEntries: ['/pnl'] },
  )
  render(<RouterProvider router={router} />)
  expect(await screen.findByRole('heading', { name: 'This page stopped working' })).toBeInTheDocument()
  expect(screen.getByText('rail')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Load the page again' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Go to Live' })).toHaveAttribute('href', '/')
  expect(screen.getByText('/pnl: price is undefined')).toBeInTheDocument()
})

it('every page of the app has it', () => {
  const [login, desk] = createRoutes()
  expect(login?.ErrorBoundary).toBe(ErrorPage)
  expect(desk?.ErrorBoundary).toBe(ErrorPage)
  expect(desk?.children?.map((route) => route.ErrorBoundary)).toEqual([ErrorPage])
})
