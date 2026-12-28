import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { mockApi, renderPage, reply } from '../../test/mockPage'
import { limitOf, type Risk } from './riskLimits'
import { RiskPanel } from './RiskPanel'

const risk = (over: Partial<Risk> = {}): Risk => ({
  ...{ dailyLossPercent: 3, maxDrawdownPercent: null, maxOpenTrades: null, trendRiskPercent: null },
  account: {
    ...{ value: 98500, lostToday: 1500, lostTodayPercent: 1.5, drawdown: 2000, drawdownPercent: 1.99 },
    ...{ openTrades: 2, heldBack: null, engineRunning: true },
  },
  ...over,
})
const GET = 'GET /api/v1/risk'
const PUT = 'PUT /api/v1/risk'

describe('risk limits', () => {
  it('shows the limits and where the account stands', async () => {
    mockApi({ [GET]: risk() })
    renderPage(<RiskPanel />)
    expect(await screen.findByLabelText('Daily loss limit, %')).toHaveValue('3')
    expect(screen.getByLabelText('Drawdown limit, %')).toHaveValue('')
    expect(screen.getByText('Lost today').nextElementSibling).toHaveTextContent('₹1,500 (1.50%)')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('sends every limit; an empty field switches its limit off', async () => {
    const calls = mockApi({ [GET]: risk(), [PUT]: risk({ dailyLossPercent: null, maxOpenTrades: 4 }) })
    renderPage(<RiskPanel />)
    await userEvent.clear(await screen.findByLabelText('Daily loss limit, %'))
    await userEvent.type(screen.getByLabelText('Most open trades'), '4')
    await userEvent.click(screen.getByRole('checkbox', { name: /^Count the drawdown/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Save risk limits' }))
    expect(await screen.findByText('Risk limits saved.')).toBeInTheDocument()
    expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({
      ...{ dailyLossPercent: null, maxDrawdownPercent: null, maxOpenTrades: 4, trendRiskPercent: null },
      countDrawdownAfresh: true,
    })
    // counting afresh is asked for once, never again with the next save
    expect(screen.getByRole('checkbox', { name: /^Count the drawdown/ })).not.toBeChecked()
  })

  it('does not send a wrong number', async () => {
    mockApi({ [GET]: risk() })
    renderPage(<RiskPanel />)
    const field = await screen.findByLabelText('Most open trades')
    await userEvent.type(field, '2.5')
    expect(field).toHaveAccessibleDescription('Enter a whole number from 1 to 100, or leave it empty.')
    expect(screen.getByRole('button', { name: 'Save risk limits' })).toBeDisabled()
  })

  it('says why no trade opens, and when the engine does not run', async () => {
    const { account } = risk()
    if (!account) throw new Error('no account')
    mockApi({
      [GET]: risk({
        account: { ...account, heldBack: 'the daily loss limit was reached', engineRunning: false },
      }),
    })
    renderPage(<RiskPanel />)
    expect(
      await screen.findByText('No new trade opens now: the daily loss limit was reached.'),
    ).toBeInTheDocument()
    expect(screen.getByText(/^The trading engine is not running/)).toBeInTheDocument()
  })

  it('shows a refusal, and asks for a newer backend when this one has no limits', async () => {
    mockApi({ [GET]: risk({ account: null }), [PUT]: reply(500, { detail: 'not saved' }) })
    const first = renderPage(<RiskPanel />)
    await userEvent.click(await screen.findByRole('button', { name: 'Save risk limits' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('not saved')
    first.unmount()
    mockApi({})
    renderPage(<RiskPanel />)
    expect(await screen.findByText(/^Risk limits need a newer backend/)).toBeInTheDocument()
  })
})

it('reads a number as people type it', () => {
  expect([limitOf(''), limitOf(' 2,5 '), limitOf('100')]).toEqual([null, 2.5, 100])
  expect(['0', '-1', '101', 'abc'].map((text) => limitOf(text))).toEqual(Array(4).fill(undefined))
  expect([limitOf('2.5', true), limitOf('3', true)]).toEqual([undefined, 3])
})
