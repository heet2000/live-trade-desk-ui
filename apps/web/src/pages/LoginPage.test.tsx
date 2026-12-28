import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { mockApi, renderPage } from '../test/mockPage'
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
    fireEvent.click(screen.getByRole('button', { name: 'Open demo workspace' }))
    expect(await screen.findByText('other page')).toBeInTheDocument()
    expect(calls[0]?.url).toBe('/api/auth/demo')
  })

  it('says how to set a new password', async () => {
    const calls = mockApi({ 'POST /api/auth/forgot': { message: 'Run `make login` in the backend folder.' } })
    renderPage(<LoginPage />, '/login')
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }))
    expect(await screen.findByText('Enter your email first.')).toBeInTheDocument()
    expect(calls).toHaveLength(0)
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
