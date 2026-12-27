import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { LiveBand } from '../../shared/LiveBand'
import { mockApi, renderPage } from '../../test/utils'
import { BrokersPanel } from './BrokersPanel'
import { toAccount } from './brokers'

const status = {
  liveTradingEnabled: false,
  installed: ['sandbox'],
  known: { sandbox: 'Sandbox (in memory, test only)', zerodha: 'Zerodha Kite (not installed)' },
  accounts: 1,
  liveAccounts: 0,
  liveStrategies: [],
  maxOrdersPerSec: 8,
  reconnectAt: '08:30',
  reconnectTz: 'Asia/Kolkata',
  reconcileSeconds: 60,
}

const sandbox = {
  accountId: 'sandbox-desk-test',
  broker: 'sandbox',
  brokerLabel: 'Sandbox (in memory, test only)',
  installed: true,
  label: 'Desk test',
  mode: 'test',
  staticIp: null,
  algoId: null,
  hasSecrets: false,
  lastCheck: {},
  lastCheckAt: null,
  createdAt: '2026-12-20T10:00:00Z',
}

const day = {
  accountId: 'sandbox-desk-test',
  strategyId: 'gold-dual-regime',
  instrumentId: 'FX:XAUUSD',
  day: '2026-11-12',
  candles: 276,
  orders: 4,
  entries: 2,
  exits: 2,
  checks: 276,
  rejected: 0,
  mismatches: [],
  matched: true,
  algoId: 'TEST-ALGO',
  maxOrdersPerSec: 8,
  maxOrdersInASecond: 2,
}

const registry = [{ strategyId: 'gold-dual-regime', name: 'Gold A+B', state: 'PAPER_TRADING' }]

describe('broker accounts', () => {
  it('checks the form before sending it', () => {
    const f = {
      label: 'Kite',
      broker: 'zerodha',
      mode: 'live' as const,
      staticIp: '',
      algoId: '',
      apiKey: '',
      apiSecret: '',
    }
    expect(toAccount({ ...f, label: ' ' })).toBe('give the account a name')
    expect(toAccount(f)).toBe('a live account needs its static IP and algo ID')
    expect(toAccount({ ...f, broker: 'sandbox' })).toBe('the sandbox is a test environment')
    expect(toAccount({ ...f, staticIp: '203.0.113.7', algoId: 'A1', apiKey: 'k' })).toMatchObject({
      broker: 'zerodha',
      mode: 'live',
      apiKey: 'k',
      apiSecret: null,
    })
  })

  it('lists accounts, runs a test day and adds an account with write-only keys', async () => {
    const calls = mockApi({
      'GET /api/v1/broker/status': status,
      'GET /api/v1/broker-accounts': [sandbox],
      'GET /api/v1/strategies': registry,
      'POST /api/v1/broker-accounts/sandbox-desk-test/test-day': day,
      'POST /api/v1/broker-accounts': {
        ...sandbox,
        accountId: 'zerodha-kite',
        broker: 'zerodha',
        hasSecrets: true,
      },
    })
    renderPage(<BrokersPanel />)
    const table = await screen.findByRole('table', { name: 'Broker accounts' })
    expect(await within(table).findByText('Desk test')).toBeInTheDocument()
    expect(
      await screen.findByText(/LIVE is off · installed: sandbox · at most 8 orders per second/),
    ).toBeInTheDocument()
    fireEvent.click(await within(table).findByRole('button', { name: 'Run a test day' }))
    expect(await screen.findByRole('status', { name: 'Test day' })).toHaveTextContent(
      'positions matched every time · algo ID TEST-ALGO · at most 2 orders in a second (limit 8)',
    )
    expect(calls.find((c) => c.url.endsWith('/test-day'))?.body).toEqual({
      strategyId: 'gold-dual-regime',
      day: null,
    })

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Kite' } })
    fireEvent.change(screen.getByLabelText('Broker'), { target: { value: 'zerodha' } })
    fireEvent.change(screen.getByLabelText('Mode'), { target: { value: 'live' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('static IP and algo ID')
    fireEvent.change(screen.getByLabelText('Static IP (set at the broker)'), {
      target: { value: '203.0.113.7' },
    })
    fireEvent.change(screen.getByLabelText('Algo ID'), { target: { value: 'A1' } })
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'secret-key' } })
    expect(screen.getByLabelText('API key')).toHaveAttribute('type', 'password')
    fireEvent.click(screen.getByRole('button', { name: 'Add account' }))
    await waitFor(() => {
      expect(
        calls.find((c) => c.method === 'POST' && c.url === '/api/v1/broker-accounts')?.body,
      ).toMatchObject({
        broker: 'zerodha',
        mode: 'live',
        staticIp: '203.0.113.7',
        algoId: 'A1',
        apiKey: 'secret-key',
      })
    })
    await waitFor(() => {
      expect(screen.getByLabelText('API key')).toHaveValue('')
    })
  })
})

describe('LIVE band', () => {
  it('stays away on paper and shows in red when LIVE is switched on', async () => {
    mockApi({ 'GET /api/v1/broker/status': status })
    const { unmount } = renderPage(
      <div>
        <LiveBand />
        page
      </div>,
    )
    await screen.findByText('page')
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('alert', { name: 'LIVE trading' })).toBeNull()
    unmount()
    mockApi({
      'GET /api/v1/broker/status': {
        ...status,
        liveTradingEnabled: true,
        liveStrategies: ['gold-dual-regime'],
      },
    })
    renderPage(<LiveBand />)
    expect(await screen.findByRole('alert', { name: 'LIVE trading' })).toHaveTextContent(
      'LIVE · real money: gold-dual-regime',
    )
  })
})
