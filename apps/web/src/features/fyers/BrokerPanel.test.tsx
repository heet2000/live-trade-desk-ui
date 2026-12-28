import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { mockApi, renderPage } from '../../test/mockPage'
import { BrokerPanel } from './BrokerPanel'
import { defaultRedirect, type FyersStatus } from './fyersQueries'

const empty: FyersStatus = {
  ...{ appId: null, redirectUri: null, hasSecret: false, loggedIn: false, tokenDay: null, readOnly: true },
  ...{ autoSync: false, includeNifty500: true, syncTimes: ['16:15', '23:45'], sync: null },
}
const ready: FyersStatus = {
  ...empty,
  ...{ appId: 'XC4AB12CD-100', redirectUri: 'https://trade.example/x', hasSecret: true },
}
const loggedIn: FyersStatus = { ...ready, loggedIn: true, tokenDay: '2026-12-21' }

it('suggests this desk as the redirect', () => {
  expect(defaultRedirect('http://localhost:8080')).toBe('http://localhost:8080/api/v1/fyers/callback')
})

describe('broker login', () => {
  it('asks for the app first, with a secret that can only be written', async () => {
    const user = userEvent.setup()
    const calls = mockApi({ 'GET /api/v1/fyers': empty, 'PUT /api/v1/fyers/config': ready })
    renderPage(<BrokerPanel />)
    const save = await screen.findByRole('button', { name: 'Save broker app' })
    expect(save).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Log in to your broker' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull() // there is nothing to go back to
    expect(screen.getByText(/cannot place an order/)).toBeInTheDocument()
    expect(screen.getByLabelText('Secret key')).toHaveAttribute('type', 'password')
    const redirectUri = `${window.location.origin}/api/v1/fyers/callback`
    expect(screen.getByLabelText('Redirect URL')).toHaveValue(redirectUri)
    await user.type(screen.getByLabelText('App ID'), 'XC4AB12CD-100')
    await user.type(screen.getByLabelText('Secret key'), 'made-up')
    await user.click(save)
    expect(await screen.findByRole('button', { name: 'Log in to your broker' })).toBeEnabled()
    expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({
      ...{ appId: 'XC4AB12CD-100', redirectUri, secret: 'made-up' },
    })
    // the page keeps neither the secret nor the whole App ID on the screen
    expect(screen.getByLabelText('Secret key')).toHaveValue('Saved')
    expect(screen.getByLabelText('App ID')).toHaveValue('•••••••••-100')
  })

  it('changes the app without the old secret, or leaves it with Cancel', async () => {
    const user = userEvent.setup()
    const calls = mockApi({ 'GET /api/v1/fyers': ready, 'PUT /api/v1/fyers/config': ready })
    renderPage(<BrokerPanel />)
    await user.click(await screen.findByRole('button', { name: 'Change broker app' }))
    expect(screen.getByLabelText('App ID')).toHaveValue('XC4AB12CD-100')
    expect(screen.getByLabelText('Secret key')).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Change broker app' }))
    await user.click(screen.getByRole('button', { name: 'Save broker app' }))
    await waitFor(() => {
      expect(calls.find((call) => call.method === 'PUT')?.body).toMatchObject({ secret: null }) // it stays
    })
  })

  it('takes a pasted address, and logs out', async () => {
    const user = userEvent.setup()
    let now = ready
    const calls = mockApi({
      'GET /api/v1/fyers': () => now,
      'POST /api/v1/fyers/token': () => (now = loggedIn),
      'DELETE /api/v1/fyers/token': () => {
        now = ready
        return null
      },
    })
    renderPage(<BrokerPanel />)
    expect(await screen.findByText('Not logged in')).toBeInTheDocument()
    await user.click(screen.getByText('Does your broker’s app use another redirect page?'))
    const code = 'https://trade.example/x?s=ok&auth_code=eyJabc'
    await user.type(screen.getByLabelText('Auth code, or the address your broker sent you to'), code)
    await user.click(screen.getByRole('button', { name: 'Use code' }))
    expect(await screen.findByText('Logged in until midnight')).toBeInTheDocument()
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({ code })
    expect(screen.getByRole('button', { name: 'Log in again' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Log out' }))
    expect(await screen.findByText('Not logged in')).toBeInTheDocument()
  })

  it('says how the broker login ended when it comes back', async () => {
    mockApi({ 'GET /api/v1/fyers': loggedIn })
    const failed = renderPage(
      <BrokerPanel />,
      '/settings',
      '/settings?fyers=error&message=That%20broker%20login%20was%20not%20started%20here',
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('That broker login was not started here')
    failed.unmount()
    renderPage(<BrokerPanel />, '/settings', '/settings?fyers=connected')
    expect(await screen.findByText('You are logged in to your broker for today.')).toBeInTheDocument()
  })
})
