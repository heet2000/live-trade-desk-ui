import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { useDesk } from '@desk/live-stream'
import { mockApi, renderPage, reply } from '../../test/mockPage'
import { PLAN_B } from '../../test/strategyData'
import { LivePage } from './LivePage'
import { EMPTY_TABS, useTabs } from './tabs'
import { instrument, snapshot, trade } from '../../test/liveData'

beforeEach(() => {
  localStorage.clear()
  useDesk.getState().reset()
  useTabs.setState({ ...EMPTY_TABS })
})

describe('Live trades', () => {
  it('says the API is not available yet when the backend answers 404', async () => {
    mockApi({})
    renderPage(<LivePage />)
    expect(await screen.findByText('Live trades need a newer backend')).toBeInTheDocument()
    expect(screen.getByText(/^Update the backend and restart it\./)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Live paper trades' })).toBeInTheDocument()
  })

  it('shows a coded error in plain words, with a retry', async () => {
    mockApi({
      'GET /api/v1/live': reply(503, {
        detail: { code: 'ENGINE_OFFLINE', message: 'The paper engine is offline.' },
      }),
    })
    renderPage(<LivePage />)
    expect(await screen.findByText('The paper engine is offline.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('opens a tab per instrument with trades; All live adds them up', async () => {
    const silver = instrument({
      instrumentId: 'MCX-SILVERM',
      name: 'Silver Mini',
      unit: 'kg',
      last: 90100,
      trades: [
        trade({
          tradeKey: 's-1',
          strategyName: 'ORB',
          side: 'sell',
          qty: 1,
          entry: 90000,
          stop: 90300,
          target: 89500,
        }),
      ],
    })
    mockApi({ 'GET /api/v1/live': snapshot([instrument(), silver]) })
    renderPage(<LivePage />)

    const strip = await screen.findByRole('tablist', { name: 'Open trades by instrument' })
    expect(within(strip).getByRole('tab', { name: /All live/ })).toHaveAttribute('aria-selected', 'true')
    // +60 on gold, -100 on silver
    expect(within(strip).getByRole('tab', { name: /All live/ })).toHaveTextContent('−₹40')
    expect(within(strip).getByRole('tab', { name: 'Gold Petal, 1 trade, +₹60' })).toBeInTheDocument()
  })

  it('closes one trade after asking, with an idempotency key', async () => {
    const calls = mockApi({
      'GET /api/v1/live': snapshot(),
      'POST /api/v1/live/trades/gp-1/close': { accepted: ['gp-1'] },
    })
    const user = userEvent.setup()
    renderPage(<LivePage />)
    await user.click(await screen.findByRole('tab', { name: /Gold Petal/ }))
    await user.click(screen.getByRole('button', { name: 'Buy 3 g, HAB, +₹60' }))
    await user.click(screen.getByRole('button', { name: 'Close trade' }))
    const dialog = screen.getByRole('dialog', { name: 'Close this trade?' })
    expect(within(dialog).getByText('+₹60')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Close trade' }))

    await waitFor(() => {
      expect(calls.find((call) => call.method === 'POST')).toBeDefined()
    })
    const post = calls.find((call) => call.method === 'POST')
    expect(post?.url).toBe('/api/v1/live/trades/gp-1/close')
    expect(post?.body).toEqual({ qty: null })
    expect(post?.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('Esc closes a dialog without doing anything', async () => {
    const calls = mockApi({ 'GET /api/v1/live': snapshot() })
    const user = userEvent.setup()
    renderPage(<LivePage />)
    await user.click(await screen.findByRole('tab', { name: /Gold Petal/ }))
    await user.click(screen.getByRole('button', { name: 'Buy 3 g, HAB, +₹60' }))
    await user.click(screen.getByRole('button', { name: 'Close trade' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(calls.some((call) => call.method === 'POST')).toBe(false)
  })

  it('prices that stopped on an earlier day say which day, so an old replay price does not look current', async () => {
    mockApi({
      'GET /api/v1/live': snapshot([instrument()], {
        feed: { status: 'stale', lastTickAt: '2025-12-09T14:00:00Z' },
      }),
    })
    renderPage(<LivePage />)
    // New York time by default
    expect(
      await screen.findByText(/^Prices stopped at 9 Dec 2025, 09:00, so this P&L is old\./),
    ).toBeInTheDocument()
  })

  it('says when there are no open trades, what runs, and where its rules are', async () => {
    mockApi({
      'GET /api/v1/live': snapshot([instrument({ trades: [] })]),
      'GET /api/v1/strategies': [PLAN_B],
    })
    renderPage(<LivePage />)
    const box = await screen.findByRole('region', { name: 'No open trades' })
    expect(await within(box).findByText(/^Gold Petal Plan B is running and waits/)).toBeInTheDocument()
    expect(within(box).getByRole('link', { name: 'See its rules' })).toHaveAttribute(
      'href',
      '/strategies/gold-petal-plan-b',
    )
  })

  it('has the paper sign and the kill switch', async () => {
    mockApi({ 'GET /api/v1/live': snapshot() })
    renderPage(<LivePage />)
    expect(await screen.findByText('Paper')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Kill switch' })).toBeInTheDocument()
  })

  it('while trading is stopped: says so, and starts it again on a click', async () => {
    const calls = mockApi({
      'GET /api/v1/live': snapshot([instrument({ trades: [] })], {
        strategiesRunning: 0,
        strategiesPaused: 1,
      }),
      'POST /api/v1/live/resume': { strategies: ['gold-petal-plan-b'] },
    })
    renderPage(<LivePage />)
    expect(await screen.findByText('Trading is stopped.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Start again' }))
    await waitFor(() => {
      expect(calls.find((call) => call.method === 'POST')?.url).toBe('/api/v1/live/resume')
    })
  })
})
