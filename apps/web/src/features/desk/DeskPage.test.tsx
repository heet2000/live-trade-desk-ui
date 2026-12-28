import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import type { Schemas } from '@desk/api-client'
import { useDisplaySettings } from '../../lib/displaySettings'
import { mockApi, renderPage, reply } from '../../test/mockPage'
import { DeskPage } from './DeskPage'
import { count, daysInWords, kindWord, milliseconds, seconds } from './deskQueries'

const health: Schemas['SystemHealth'] = {
  status: 'down',
  checkedAt: '2026-01-05T04:00:00Z',
  parts: [
    { key: 'database', name: 'Database', status: 'ok', message: 'It answers.', lastSeen: null },
    {
      key: 'engine',
      name: 'Trading engine',
      status: 'down',
      message: 'No sign of life for 5 min.',
      lastSeen: '2026-01-05T03:55:00Z',
    },
    {
      key: 'queue',
      name: 'Price history queue',
      status: 'warning',
      message: 'An update failed.',
      lastSeen: null,
    },
  ],
  numbers: {
    ...{ requests: 1200, failedRequests: 3, requestP95Ms: 41.6, queryP95Ms: 2400, openPages: 2 },
    ...{ engineStepMs: null, lastPriceAgeS: 400, pricesWaiting: 0, jobsWaiting: 1, jobsGivenUp: 0 },
    ...{ oldestJobS: 7300, alertsLost: 0, taskRestarts: 0 },
  },
}
const item = (key: string, kind: string, actor: string | null = null) => ({
  ...{ key, kind, actor, at: '2026-01-05T03:50:00Z', message: `message ${key}` },
})
const HEALTH = 'GET /api/v1/health'
const ACTIVITY = 'GET /api/v1/activity'
const first = { items: [item('1', 'entry'), item('2', 'paused', 'owner@example.test')], nextCursor: 'older' }

beforeEach(() => {
  useDisplaySettings.setState({ timeZone: 'Asia/Kolkata' })
})

describe('Desk health', () => {
  it('says of every part whether it works, in words', async () => {
    mockApi({ [HEALTH]: health, [ACTIVITY]: first })
    renderPage(<DeskPage />)
    const table = await screen.findByRole('table', { name: 'Parts of the desk' })
    const engine = within(table).getByRole('row', { name: /^Trading engine/ })
    expect(engine).toHaveTextContent('Down')
    expect(engine).toHaveTextContent('No sign of life for 5 min.')
    expect(engine).toHaveTextContent('09:25')
    expect(within(table).getByRole('row', { name: /^Database/ })).toHaveTextContent('Works')
    expect(within(table).getByRole('row', { name: /^Price history queue/ })).toHaveTextContent('Look at this')
    expect(screen.getByText('Answer time').nextElementSibling).toHaveTextContent('42 ms')
    expect(screen.getByText('Engine step').nextElementSibling).toHaveTextContent('—')
  })

  it('lists what happened and who did it, a page at a time', async () => {
    const calls = mockApi({
      [HEALTH]: health,
      [ACTIVITY]: (url: string) =>
        url.includes('cursor=older') ? { items: [item('3', 'exit')], nextCursor: null } : first,
    })
    renderPage(<DeskPage />)
    const table = await screen.findByRole('table', { name: 'What happened' })
    expect(within(table).getByRole('row', { name: /message 1/ })).toHaveTextContent('The rules')
    expect(within(table).getByRole('row', { name: /message 2/ })).toHaveTextContent('owner@example.test')
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(await within(table).findByRole('row', { name: /message 3/ })).toHaveTextContent('Closed')
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'By a person' }))
    await waitFor(() => {
      expect(calls.map((call) => call.url)).toContain('/api/v1/activity?who=people')
    })
  })

  it('lists the days that are missing in the price history', async () => {
    const file = { first: '2020-01-01', last: '2026-01-02', early: [], earlyCount: 0 }
    mockApi({
      'GET /api/v1/fyers/gaps': [
        { ...file, name: 'SILVER', description: 'Silver', missing: ['2026-01-02'], missingCount: 1 },
        { ...file, name: 'NIFTY', description: 'Nifty 50', missing: [], missingCount: 0 },
      ],
    })
    renderPage(<DeskPage />)
    const table = await screen.findByRole('table', { name: 'Price history' })
    expect(within(table).getByRole('row', { name: /^Silver/ })).toHaveTextContent('2 Jan 2026')
    expect(within(table).getByRole('row', { name: /^Nifty 50/ })).toHaveTextContent('NoneNone')
  })

  it('says when nothing happened, and when something fails', async () => {
    mockApi({
      [HEALTH]: reply(500, { detail: 'no answer' }),
      [ACTIVITY]: { items: [], nextCursor: null },
      'GET /api/v1/fyers/gaps': [],
    })
    renderPage(<DeskPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('no answer')
    expect(await screen.findByText('Nothing yet.')).toBeInTheDocument()
    expect(await screen.findByText('No price history is downloaded yet.')).toBeInTheDocument()
  })

  it('asks for a newer backend when this one has no such address', async () => {
    mockApi({})
    renderPage(<DeskPage />)
    expect(await screen.findByText(/^Desk health needs a newer backend/)).toBeInTheDocument()
    expect(await screen.findByText(/^This list needs a newer backend/)).toBeInTheDocument()
    expect(await screen.findByText(/^This check needs a newer backend/)).toBeInTheDocument()
  })
})

describe('words and numbers', () => {
  it('has a unit for each size, and a dash for what is not known', () => {
    expect([milliseconds(41.6), milliseconds(2400), milliseconds(null)]).toEqual(['42 ms', '2.4 s', '—'])
    expect([seconds(45), seconds(400), seconds(7300), seconds(null)]).toEqual(['45 s', '6 min', '2 h', '—'])
    expect([count(120000), count(null)]).toEqual(['1,20,000', '—'])
  })

  it('names the three newest days and counts the rest', () => {
    const days = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']
    expect(daysInWords([], 0)).toBe('None')
    expect(daysInWords(days.slice(2), 2)).toBe('24 Dec 2026, 23 Dec 2026')
    expect(daysInWords(days, 12)).toBe('12: 24 Dec 2026, 23 Dec 2026, 22 Dec 2026 and older')
  })

  it('shows a kind that it does not know as the backend names it', () => {
    expect([kindWord('stop_moved'), kindWord('new_kind')]).toEqual(['Stop moved', 'new kind'])
  })
})
