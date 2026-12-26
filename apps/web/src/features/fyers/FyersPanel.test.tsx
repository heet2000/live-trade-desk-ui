import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { mockApi, renderPage } from '../../test/utils'
import { FyersPanel } from './FyersPanel'
import { daysBefore, defaultRedirect, type FyersStatus } from './fyers'

const instruments = [
  {
    instrumentId: 'MCX:GOLDM',
    name: 'Gold Mini futures, continuous (front month)',
    dataSymbol: 'GOLDM',
    suggestedSymbol: '',
    kind: 'future' as const,
    candles: 0,
    first: null,
    last: null,
  },
  {
    instrumentId: 'NSE:NIFTY',
    name: 'NIFTY 50 futures, continuous',
    dataSymbol: 'NIFTY',
    suggestedSymbol: 'NSE:NIFTY50-INDEX',
    kind: 'index' as const,
    candles: 37_500,
    first: '2026-09-01T03:45:00Z',
    last: '2026-12-18T10:00:00Z',
  },
]

const empty: FyersStatus = {
  appId: null,
  redirectUri: null,
  hasSecret: false,
  loggedIn: false,
  tokenDay: null,
  readOnly: true,
  instruments,
  jobs: [],
  autoSync: false,
  includeNifty500: true,
  syncTimes: ['16:15', '23:45'],
  sync: null,
}

describe('helpers', () => {
  it('suggests this desk as the redirect and dates for the form', () => {
    expect(defaultRedirect('http://localhost:8080')).toBe('http://localhost:8080/api/v1/fyers/callback')
    expect(daysBefore(new Date('2026-12-21T12:00:00Z'), 90)).toBe('2026-09-22')
  })
})

describe('FYERS panel', () => {
  it('saves the app with a write-only secret; login waits for setup', async () => {
    const saved = {
      ...empty,
      appId: 'XC4AB12CD-100',
      redirectUri: 'http://localhost:3000/api/v1/fyers/callback',
      hasSecret: true,
    }
    const calls = mockApi({ 'GET /api/v1/fyers': empty, 'PUT /api/v1/fyers/config': saved })
    renderPage(<FyersPanel />)
    expect(await screen.findByRole('button', { name: 'Log in to FYERS' })).toBeDisabled()
    expect(screen.getByText(/Nothing here can place an order/)).toBeInTheDocument()
    expect(screen.getByLabelText('Secret key')).toHaveAttribute('type', 'password')
    expect(screen.getByLabelText(/Redirect URL/)).toHaveValue(
      `${window.location.origin}/api/v1/fyers/callback`,
    )
    fireEvent.change(screen.getByLabelText('App ID'), { target: { value: 'XC4AB12CD-100' } })
    fireEvent.change(screen.getByLabelText('Secret key'), { target: { value: 'shh' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save FYERS app' }))
    await waitFor(() => {
      expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
        appId: 'XC4AB12CD-100',
        redirectUri: `${window.location.origin}/api/v1/fyers/callback`,
        secret: 'shh',
      })
    })
    expect(await screen.findByRole('button', { name: 'Log in to FYERS' })).toBeEnabled()
    expect(screen.getByLabelText('Secret key')).toHaveAttribute(
      'placeholder',
      'Saved · enter a new one to replace it',
    )
  })

  it('takes a pasted address, and imports candles once logged in', async () => {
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
      'POST /api/v1/fyers/imports': { jobId: 'j1', status: 'queued' },
    })
    renderPage(<FyersPanel />)
    expect(await screen.findByRole('button', { name: 'Import candles' })).toBeDisabled()
    expect(screen.getByRole('table', { name: 'Stored candles' })).toHaveTextContent('37,500')
    fireEvent.click(screen.getByText('Your FYERS app uses another redirect page?'))
    fireEvent.change(screen.getByLabelText('Auth code or the address FYERS sent you to'), {
      target: { value: 'https://trade.fyers.in/x?s=ok&auth_code=eyJabc' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Use code' }))
    expect(await screen.findByText(/Logged in for 2026-12-21/)).toBeInTheDocument()
    expect(calls.find((c) => c.url === '/api/v1/fyers/token')?.body).toEqual({
      code: 'https://trade.fyers.in/x?s=ok&auth_code=eyJabc',
    })
    // GOLDM: all history with the front month found by the server
    const importBtn = screen.getByRole('button', { name: 'Import candles' })
    expect(importBtn).toBeEnabled()
    expect(screen.queryByLabelText('From')).not.toBeInTheDocument()
    fireEvent.click(importBtn)
    await waitFor(() => {
      expect(calls.find((c) => c.url === '/api/v1/fyers/imports')?.body).toEqual({
        instrumentId: 'MCX:GOLDM',
      })
    })
    // or a given contract between two dates
    fireEvent.change(screen.getByLabelText('FYERS symbol'), { target: { value: 'mcx:goldm27febfut' } })
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'dates' } })
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-10-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-18' } })
    await waitFor(() => {
      expect(importBtn).toBeEnabled()
    })
    fireEvent.click(importBtn)
    await waitFor(() => {
      expect(calls.filter((c) => c.url === '/api/v1/fyers/imports')[1]?.body).toEqual({
        instrumentId: 'MCX:GOLDM',
        symbol: 'MCX:GOLDM27FEBFUT',
        from: '2026-10-01',
        to: '2026-12-18',
      })
    })
    fireEvent.change(screen.getByLabelText('Instrument'), { target: { value: 'NSE:NIFTY' } })
    expect(screen.getByLabelText('FYERS symbol')).toHaveValue('NSE:NIFTY50-INDEX')
  })

  it('says how the FYERS login ended when it comes back', async () => {
    mockApi({ 'GET /api/v1/fyers': { ...empty, loggedIn: true, tokenDay: '2026-12-21' } })
    renderPage(
      <FyersPanel />,
      '/settings',
      '/settings?fyers=error&message=that%20FYERS%20login%20is%20not%20from%20this%20desk',
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('that FYERS login is not from this desk')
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
    fireEvent.click(screen.getByLabelText('Sync now also downloads every Nifty 500 stock'))
    await waitFor(() => {
      expect(calls.find((c) => c.url === '/api/v1/fyers/sync-options')?.body).toEqual({
        autoSync: false,
        includeNifty500: false,
      })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    await waitFor(() => {
      expect(calls.some((c) => c.url === '/api/v1/fyers/sync' && c.method === 'POST')).toBe(true)
    })
  })
})
