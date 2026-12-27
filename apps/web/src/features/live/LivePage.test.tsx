import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { useDesk } from '@desk/live-stream'
import { mockApi, renderPage, reply } from '../../test/utils'
import { KillSwitchButton } from './KillSwitch'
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
    expect(await screen.findByText('Live Trades is not available yet')).toBeInTheDocument()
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
    expect(screen.getByRole('button', { name: 'Buy 3 g, HAB, +₹60' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Close Buy 3 g, HAB' }))
    const dialog = screen.getByRole('dialog', { name: 'Close this trade?' })
    expect(within(dialog).getByText('+₹60')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Close trade' }))

    await waitFor(() => {
      expect(calls.find((c) => c.method === 'POST')).toBeDefined()
    })
    const post = calls.find((c) => c.method === 'POST')
    expect(post?.url).toBe('/api/v1/live/trades/gp-1/close')
    expect(post?.body).toEqual({ qty: null })
    expect(post?.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('Esc closes a dialog without doing anything', async () => {
    const calls = mockApi({ 'GET /api/v1/live': snapshot() })
    const user = userEvent.setup()
    renderPage(<LivePage />)
    await user.click(await screen.findByRole('tab', { name: /Gold Petal/ }))
    await user.click(screen.getByRole('button', { name: 'Close Buy 3 g, HAB' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('says when there are no open trades', async () => {
    mockApi({ 'GET /api/v1/live': snapshot([instrument({ trades: [] })]) })
    renderPage(<LivePage />)
    expect(await screen.findByText('No open trades')).toBeInTheDocument()
  })
})

describe('Kill switch', () => {
  it('needs STOP typed exactly before it closes everything', async () => {
    const calls = mockApi({ 'POST /api/v1/live/kill-switch': { accepted: ['gp-1'] } })
    useDesk.getState().seedLive(snapshot())
    const user = userEvent.setup()
    renderPage(<KillSwitchButton className="rail-kill" />)

    await user.click(screen.getByRole('button', { name: /Kill switch/ }))
    const dialog = screen.getByRole('dialog', { name: 'Stop everything?' })
    const ok = within(dialog).getByRole('button', { name: 'Stop everything' })
    expect(ok).toBeDisabled()
    await user.type(within(dialog).getByLabelText('Type STOP to confirm'), 'stop')
    expect(ok).toBeDisabled()
    await user.clear(within(dialog).getByLabelText('Type STOP to confirm'))
    await user.type(within(dialog).getByLabelText('Type STOP to confirm'), 'STOP')
    expect(ok).toBeEnabled()
    await user.click(ok)

    await waitFor(() => {
      expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ confirm: 'STOP' })
    })
  })
})
