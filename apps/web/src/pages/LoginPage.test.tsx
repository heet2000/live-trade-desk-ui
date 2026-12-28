import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { mockApi, renderPage, reply } from '../test/mockPage'
import { LoginPage } from './LoginPage'

const user = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'demo@xauusd-desk.dev',
  display_name: 'Demo',
  is_demo: true,
}

describe('LoginPage', () => {
  it('opens the demo workspace and leaves the login page', async () => {
    const calls = mockApi({ 'POST /api/auth/demo': user })
    renderPage(<LoginPage />, '/login')
    // this backend has no /api/auth/options (404): it is an older one, and its demo is on
    fireEvent.click(await screen.findByRole('button', { name: 'Open demo workspace' }))
    expect(await screen.findByText('other page')).toBeInTheDocument()
    expect(calls.at(-1)?.url).toBe('/api/auth/demo')
  })

  it('offers no demo when the backend has it switched off', async () => {
    const calls = mockApi({ 'GET /api/auth/options': { demo: false } })
    const { queryClient } = renderPage(<LoginPage />, '/login')
    await waitFor(() => {
      expect(queryClient.isFetching()).toBe(0)
    })
    expect(calls).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Open demo workspace' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('says when there were too many tries, and when a new password cannot be asked for', async () => {
    mockApi({
      'POST /api/auth/login': reply(429, {
        detail: { code: 'TOO_MANY_TRIES', message: 'Too many tries. Wait 15 minutes.' },
      }),
      'POST /api/auth/forgot': reply(500, { detail: 'not now' }),
    })
    renderPage(<LoginPage />, '/login')
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.c' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tries. Wait 15 minutes.')
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }))
    expect(await screen.findByText('not now')).toBeInTheDocument()
  })

  it('says how to set a new password', async () => {
    const calls = mockApi({ 'POST /api/auth/forgot': { message: 'Run `make login` in the backend folder.' } })
    renderPage(<LoginPage />, '/login')
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }))
    expect(await screen.findByText('Enter your email first.')).toBeInTheDocument()
    expect(calls.filter((call) => call.method === 'POST')).toEqual([])
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.c' } })
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }))
    expect(await screen.findByText(/make login/)).toBeInTheDocument()
  })

  it('shows the server message on a wrong password', async () => {
    mockApi({})
    renderPage(<LoginPage />, '/login')
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.c' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('not found')
  })
})
