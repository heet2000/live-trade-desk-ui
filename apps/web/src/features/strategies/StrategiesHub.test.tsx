import { act, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { useDesk } from '@desk/live-stream'
import { instrument, snapshot, trade } from '../../test/liveData'
import { PLAN_B } from '../../test/strategyData'
import { mockApi, renderPage, reply } from '../../test/mockPage'
import { StrategiesHub } from './StrategiesHub'

const banner = () => screen.findByRole('link', { name: /^Gold Petal Plan B, / })

beforeEach(() => {
  useDesk.getState().reset()
})

describe('Strategies', () => {
  it('shows a banner for the strategy, which opens its rules', async () => {
    const calls = mockApi({ 'GET /api/v1/strategies': [PLAN_B] })
    renderPage(<StrategiesHub />, '/strategies')

    const petal = await banner()
    expect(petal).toHaveAttribute('href', '/strategies/gold-petal-plan-b')
    expect(petal).toHaveAccessibleName('Gold Petal Plan B, Paper trading: read its rules')
    expect(within(petal).getByRole('heading', { level: 2, name: 'Gold Petal Plan B' })).toBeInTheDocument()
    expect(within(petal).getByText('MCX:GOLDPETAL · 1m')).toBeInTheDocument()
    expect(within(petal).getByText('gold-petal-plan-b · v1')).toBeInTheDocument()
    expect(within(petal).getByText('Read the rules (PDF)')).toBeInTheDocument()
    expect(screen.getByText(/1 of 1 in paper trading/)).toBeInTheDocument()
    expect(calls.map((call) => call.url)).toEqual(['/api/v1/strategies'])
    expect(screen.queryByRole('button')).toBeNull() // view only
  })

  it('counts open trades from Live paper trades, and shows a dash while that is missing', async () => {
    mockApi({ 'GET /api/v1/strategies': [PLAN_B] })
    renderPage(<StrategiesHub />, '/strategies')
    const open = async () => within(await banner()).getByText('Open trades').nextElementSibling
    expect(await open()).toHaveTextContent('–')
    act(() => {
      useDesk.getState().seedLive(snapshot([instrument({ trades: [] })]))
    })
    expect(await open()).toHaveTextContent('0')
    act(() => {
      useDesk.getState().reset()
      const two = [trade({ tradeKey: 'gp-1' }), trade({ tradeKey: 'gp-2' })]
      useDesk.getState().seedLive(snapshot([instrument({ trades: two })]))
    })
    expect(await open()).toHaveTextContent('2')
  })

  it('says when it is paused', async () => {
    mockApi({ 'GET /api/v1/strategies': [{ ...PLAN_B, state: 'PAUSED' }] })
    renderPage(<StrategiesHub />, '/strategies')
    expect(await banner()).toHaveAccessibleName('Gold Petal Plan B, Paused: read its rules')
    expect(screen.getByText(/0 of 1 in paper trading/)).toBeInTheDocument()
  })

  it('says so when there is no strategy, and shows an error of the backend', async () => {
    mockApi({ 'GET /api/v1/strategies': [] })
    const first = renderPage(<StrategiesHub />, '/strategies')
    expect(await screen.findByText('There are no strategies yet.')).toBeInTheDocument()
    first.unmount()
    mockApi({ 'GET /api/v1/strategies': reply(500, { detail: 'database is down' }) })
    renderPage(<StrategiesHub />, '/strategies')
    expect(await screen.findByRole('alert')).toHaveTextContent('database is down')
    expect(screen.queryByText('There are no strategies yet.')).toBeNull()
  })
})
