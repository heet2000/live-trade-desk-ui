import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { mockApi, renderPage } from '../../test/mockPage'
import { FyersPanel } from './FyersPanel'
import { defaultRedirect, type FyersStatus } from './fyersQueries'

const empty: FyersStatus = {
  appId: null,
  redirectUri: null,
  hasSecret: false,
  loggedIn: false,
  tokenDay: null,
  readOnly: true,
  autoSync: false,
  includeNifty500: true,
  syncTimes: ['16:15', '23:45'],
  sync: null,
}

describe('helpers', () => {
  it('suggests this desk as the redirect', () => {
    expect(defaultRedirect('http://localhost:8080')).toBe('http://localhost:8080/api/v1/fyers/callback')
  })
})

describe('broker panel', () => {
  it('saves the app with a write-only secret; login waits for setup', async () => {
    const saved = {
      ...empty,
      appId: 'XC4AB12CD-100',
      redirectUri: 'http://localhost:3000/api/v1/fyers/callback',
      hasSecret: true,
    }
    const calls = mockApi({ 'GET /api/v1/fyers': empty, 'PUT /api/v1/fyers/config': saved })
    renderPage(<FyersPanel />)
    expect(await screen.findByRole('button', { name: 'Log in to your broker' })).toBeDisabled()
    expect(screen.getByText(/cannot place an order/)).toBeInTheDocument()
    expect(screen.getByLabelText('Secret key')).toHaveAttribute('type', 'password')
    expect(screen.getByLabelText(/Redirect URL/)).toHaveValue(
      `${window.location.origin}/api/v1/fyers/callback`,
    )
    fireEvent.change(screen.getByLabelText('App ID'), { target: { value: 'XC4AB12CD-100' } })
    fireEvent.change(screen.getByLabelText('Secret key'), { target: { value: 'shh' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save broker app' }))
    await waitFor(() => {
      expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({
        appId: 'XC4AB12CD-100',
        redirectUri: `${window.location.origin}/api/v1/fyers/callback`,
        secret: 'shh',
      })
    })
    expect(await screen.findByRole('button', { name: 'Log in to your broker' })).toBeEnabled()
    expect(screen.getByLabelText('Secret key')).toHaveAttribute(
      'placeholder',
      'Saved. Enter a new one to replace it.',
    )
  })

  it('takes a pasted address', async () => {
    const ready = {
      ...empty,
      appId: 'XC4AB12CD-100',
      redirectUri: 'https://trade.fyers.in/x',
      hasSecret: true,
    }
    const loggedIn = { ...ready, loggedIn: true, tokenDay: '2026-12-21' }
    let now: FyersStatus = ready
    const calls = mockApi({
      'GET /api/v1/fyers': () => now,
      'POST /api/v1/fyers/token': () => {
        now = loggedIn
        return loggedIn
      },
    })
    renderPage(<FyersPanel />)
    expect(await screen.findByRole('button', { name: 'Sync now' })).toBeDisabled()
    fireEvent.click(screen.getByText('Does your broker’s app use another redirect page?'))
    fireEvent.change(screen.getByLabelText('Auth code, or the address your broker sent you to'), {
      target: { value: 'https://trade.fyers.in/x?s=ok&auth_code=eyJabc' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Use code' }))
    expect(await screen.findByText(/Logged in for 2026-12-21/)).toBeInTheDocument()
    expect(calls.find((call) => call.url === '/api/v1/fyers/token')?.body).toEqual({
      code: 'https://trade.fyers.in/x?s=ok&auth_code=eyJabc',
    })
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeEnabled()
  })

  it('says how the broker login ended when it comes back', async () => {
    mockApi({ 'GET /api/v1/fyers': { ...empty, loggedIn: true, tokenDay: '2026-12-21' } })
    renderPage(
      <FyersPanel />,
      '/settings',
      '/settings?fyers=error&message=That%20broker%20login%20was%20not%20started%20here',
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('That broker login was not started here')
  })
})

describe('data folder sync', () => {
  it('shows what is up to date, saves the options and starts a sync', async () => {
    const live = { ...empty, loggedIn: true, tokenDay: '2026-12-21' }
    const calls = mockApi({
      'GET /api/v1/fyers': live,
      'GET /api/v1/fyers/datasets': {
        folder: '/data/fyers',
        base: [
          {
            name: 'SENSEX',
            kind: 'index',
            description: 'BSE SENSEX index',
            state: 'current',
            last: '2026-12-21 15:29:00',
          },
          {
            name: 'MIDCPNIFTY',
            kind: 'index',
            description: 'NIFTY Midcap Select index',
            state: 'missing',
            last: null,
          },
        ],
        nifty500: [
          {
            name: 'RELIANCE',
            kind: 'equity',
            description: 'Reliance',
            state: 'current',
            last: '2026-12-21 15:29:00',
          },
          { name: 'TCS', kind: 'equity', description: 'TCS', state: 'stale', last: '2026-12-18 15:29:00' },
        ],
        nifty500Counts: { current: 1, stale: 1, partial: 0, missing: 0 },
      },
      'PUT /api/v1/fyers/sync-options': { ...live, includeNifty500: false },
      'POST /api/v1/fyers/sync': {
        status: 'queued',
        reason: 'started from Settings',
        startedAt: '2026-12-21T10:00:00Z',
      },
    })
    renderPage(<FyersPanel />)
    const table = await screen.findByRole('table', { name: 'Data folder' })
    expect(table).toHaveTextContent('SENSEX')
    expect(table).toHaveTextContent('not downloaded')
    expect(table).toHaveTextContent('1 up to date · 1 to do')
    expect(screen.getByText(/TCS \(behind\)/)).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Include every Nifty 500 stock when I press Sync now'))
    await waitFor(() => {
      expect(calls.find((call) => call.url === '/api/v1/fyers/sync-options')?.body).toEqual({
        autoSync: false,
        includeNifty500: false,
      })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    await waitFor(() => {
      expect(calls.some((call) => call.url === '/api/v1/fyers/sync' && call.method === 'POST')).toBe(true)
    })
  })
})
