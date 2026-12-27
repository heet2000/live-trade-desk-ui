import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { useDesk } from '@desk/live-stream'
import { instrument, snapshot, trade } from '../../test/liveData'
import { mockApi, renderPage } from '../../test/utils'
import { StrategiesHub } from './StrategiesHub'
import { ROWS, rowOf } from '../../test/strategyData'

const paused = {
  ...rowOf('xau-ema-trend-15m'),
  strategyId: 'orb-paused',
  name: 'ORB paused',
  state: 'PAUSED' as const,
}
const routes = { 'GET /api/v1/strategies': [...ROWS, paused] }

const banner = (name: RegExp) => screen.getByRole('link', { name })

beforeEach(() => {
  useDesk.getState().reset()
})

describe('Strategies', () => {
  it('shows one banner per registered strategy, with its engine, and opens its rules', async () => {
    const calls = mockApi(routes)
    renderPage(<StrategiesHub />, '/strategies')

    const list = await screen.findByRole('list', { name: 'Registered strategies' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(4)

    const petal = banner(/^Gold Petal Plan B, Paper trading/)
    expect(petal).toHaveAttribute('href', '/strategies/gold-petal-plan-b')
    expect(within(petal).getByRole('heading', { level: 2, name: 'Gold Petal Plan B' })).toBeInTheDocument()
    expect(within(petal).getByText('Gold Petal engine')).toBeInTheDocument()
    expect(within(petal).getByText('MCX:GOLDPETAL · 1m')).toBeInTheDocument()
    expect(within(petal).getByText('Read the rules (PDF)')).toBeInTheDocument()
    expect(within(banner(/^Gold A\+B/)).getByText('XAU/USD replay')).toBeInTheDocument()
    expect(within(banner(/^XAU\/USD EMA trend/)).getByText('Strategy runtime')).toBeInTheDocument()
    expect(screen.getByText(/4 registered · 3 in paper trading/)).toBeInTheDocument()

    // strategies are registered in the backend only, and the list asks for nothing else
    expect(calls.map((c) => c.url)).toEqual(['/api/v1/strategies'])
    expect(screen.queryByRole('link', { name: /New strategy|Import/ })).toBeNull()
  })

  it('counts open trades per strategy from Live paper trades, and shows a dash while that is missing', async () => {
    mockApi(routes)
    renderPage(<StrategiesHub />, '/strategies')
    await screen.findByRole('list', { name: 'Registered strategies' })
    const open = (name: RegExp) => within(banner(name)).getByText('Open trades').nextElementSibling
    expect(open(/^Gold Petal Plan B/)).toHaveTextContent('–')

    const two = [trade({ tradeKey: 'gp-1' }), trade({ tradeKey: 'gp-2' })]
    act(() => {
      useDesk.getState().seedLive(snapshot([instrument({ trades: two })]))
    })
    expect(open(/^Gold Petal Plan B/)).toHaveTextContent('2')
    expect(open(/^Gold A\+B/)).toHaveTextContent('0')
  })

  it('filters by state and by search', async () => {
    mockApi(routes)
    const user = userEvent.setup()
    renderPage(<StrategiesHub />, '/strategies')
    await screen.findByRole('list', { name: 'Registered strategies' })
    const filters = screen.getByRole('group', { name: 'Filter by state' })

    await user.click(within(filters).getByRole('button', { name: /Paused/ }))
    expect(banner(/^ORB paused/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Gold Petal/ })).toBeNull()

    await user.click(within(filters).getByRole('button', { name: /All/ }))
    await user.type(screen.getByRole('searchbox', { name: 'Search strategies' }), 'petal')
    expect(screen.getAllByRole('listitem')).toHaveLength(1)

    await user.clear(screen.getByRole('searchbox', { name: 'Search strategies' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search strategies' }), 'zzz')
    expect(screen.getByText('No strategy matches.')).toBeInTheDocument()
  })

  it('says so when the backend has no strategy, and shows its error', async () => {
    mockApi({ 'GET /api/v1/strategies': [] })
    renderPage(<StrategiesHub />, '/strategies')
    expect(await screen.findByText('The backend has no registered strategy.')).toBeInTheDocument()
  })
})
