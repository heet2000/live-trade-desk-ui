import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { mockApi, renderPage } from '../../test/mockPage'
import type { FyersDataset } from './fyersQueries'
import { newestInWords } from './newestInWords'
import { PriceHistoryPanel } from './PriceHistoryPanel'

const file = (name: string, last: string | null, state: FyersDataset['state'] = 'current'): FyersDataset => ({
  ...{ name, kind: 'index', description: `${name} index`, state, last },
})
const NEWEST = '2026-12-21 15:29:00'
const OLDER = '2026-12-18 15:29:00'
const broker = {
  ...{ appId: 'AB-100', redirectUri: 'x', hasSecret: true, loggedIn: true, tokenDay: '2026-12-21' },
  ...{ readOnly: true, autoSync: false, includeNifty500: true, syncTimes: ['16:15', '23:45'], sync: null },
}
const datasets = {
  folder: '/data',
  base: [file('SENSEX', NEWEST), file('MIDCPNIFTY', null, 'missing')],
  nifty500: [file('RELIANCE', NEWEST), file('TCS', OLDER, 'stale')],
  nifty500Counts: { current: 1, stale: 1, partial: 0, missing: 0 },
}

describe('price history', () => {
  it('shows what is up to date, saves the options and starts a sync', async () => {
    const user = userEvent.setup()
    const calls = mockApi({
      'GET /api/v1/fyers': broker,
      'GET /api/v1/fyers/datasets': datasets,
      'PUT /api/v1/fyers/sync-options': { ...broker, includeNifty500: false },
      'POST /api/v1/fyers/sync': { status: 'queued', reason: '', startedAt: '2026-12-21T10:00:00Z' },
    })
    renderPage(<PriceHistoryPanel />)
    const list = await screen.findByRole('list', { name: 'Saved price history' })
    expect(within(list).getByText('SENSEX')).toHaveAttribute(
      'title',
      `SENSEX index: up to date, newest candle ${NEWEST} (India time)`,
    )
    expect(within(list).getByText('MIDCPNIFTY')).toHaveAttribute('title', 'MIDCPNIFTY index: not downloaded')
    expect(list).toHaveTextContent('NIFTY 500: 2 stocks')
    expect(screen.getByText('1 behind')).toBeInTheDocument()
    expect(screen.getByText('Not downloaded yet: MIDCPNIFTY.')).toBeInTheDocument()
    expect(screen.getByText('TCS (behind)')).toBeInTheDocument()
    expect(
      screen.getByRole('switch', { name: /^Update by itself after login, 16:15 and 23:45/ }),
    ).not.toBeChecked()
    await user.click(screen.getByRole('switch', { name: 'Include every Nifty 500 stock' }))
    await waitFor(() => {
      expect(calls.find((call) => call.url === '/api/v1/fyers/sync-options')?.body).toEqual({
        ...{ autoSync: false, includeNifty500: false },
      })
    })
    await user.click(screen.getByRole('button', { name: 'Sync now' }))
    await waitFor(() => {
      expect(calls.some((call) => call.url === '/api/v1/fyers/sync' && call.method === 'POST')).toBe(true)
    })
  })

  it('cannot sync without the login, or twice at the same time', async () => {
    mockApi({ 'GET /api/v1/fyers': { ...broker, loggedIn: false }, 'GET /api/v1/fyers/datasets': datasets })
    const first = renderPage(<PriceHistoryPanel />)
    expect(await screen.findByRole('button', { name: 'Sync now' })).toBeDisabled()
    expect(screen.getByText('Log in to your broker first.')).toBeInTheDocument()
    first.unmount()
    const sync = {
      ...{ status: 'running', reason: '', message: 'Updating.', current: 'SENSEX', done: 1, total: 4 },
      ...{ failed: ['TCS: no answer'], startedAt: '2026-12-21T10:00:00Z' },
    }
    mockApi({ 'GET /api/v1/fyers': { ...broker, sync }, 'GET /api/v1/fyers/datasets': datasets })
    renderPage(<PriceHistoryPanel />)
    expect(await screen.findByRole('button', { name: 'Syncing…' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Updating. Now: SENSEX.')
    expect(screen.getByRole('progressbar', { name: 'Sync progress' })).toHaveAttribute('aria-valuenow', '25')
    expect(screen.getByText('TCS: no answer')).toBeInTheDocument()
  })
})

it('says in one sentence how new the saved prices are', () => {
  expect(newestInWords([])).toBe('No price history is downloaded yet.')
  expect(newestInWords([file('A', null)])).toBe('No price history is downloaded yet.')
  expect(newestInWords([file('A', NEWEST), file('B', NEWEST)])).toBe(
    'The newest saved candle of every index and commodity is from 21 Dec.',
  )
  expect(newestInWords([file('A', NEWEST), file('B', OLDER), file('C', OLDER)])).toBe(
    'Furthest behind: B and C, with a newest candle from 18 Dec.',
  )
})
