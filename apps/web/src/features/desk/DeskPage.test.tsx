import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import type { Schemas } from '@desk/api-client'
import { useDisplaySettings } from '../../lib/displaySettings'
import { mockApi, renderPage, reply } from '../../test/mockPage'
import { DeskPage } from './DeskPage'
import { count, daysInWords, milliseconds, seconds } from './deskQueries'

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
const HEALTH = 'GET /api/v1/health'
const ACTIVITY = 'GET /api/v1/activity/day'
const group = (over: Partial<Schemas['ActivityGroup']> = {}): Schemas['ActivityGroup'] => ({
  ...{ kind: 'entry', actor: null, message: 'Buy 3 g opened', count: 1, times: ['2026-01-05T03:50:00Z'] },
  ...over,
})
const day = (groups: Schemas['ActivityGroup'][], previousDay: string | null = null) => ({
  ...{ day: '2026-01-05', groups, previousDay },
})

beforeEach(() => {
  useDisplaySettings.setState({ timeZone: 'Asia/Kolkata' })
})

describe('Desk health', () => {
  it('says of every part whether it works, in words', async () => {
    mockApi({ [HEALTH]: health })
    renderPage(<DeskPage />)
    const parts = within(await screen.findByRole('list', { name: 'Parts of the desk' })).getAllByRole(
      'listitem',
    )
    expect(parts.map((part) => part.textContent)).toEqual([
      'DatabaseIt answersWorks',
      'Trading engineNo sign of life for 5 minDown',
      'Price history queueAn update failedLook at this',
    ])
    expect(parts[1]).toHaveAttribute('title', expect.stringContaining('09:25'))
    expect(screen.getByRole('region', { name: 'Summary' })).toHaveTextContent('2 of 3 parts need a look')
    expect(screen.getByText('Answer time').nextElementSibling).toHaveTextContent('42 ms')
    expect(screen.getByText('Engine step').nextElementSibling).toHaveTextContent('—')
    expect(screen.getByText('Failed requests').nextElementSibling).toHaveTextContent('3 of 1,200')
  })

  it('shows when the price feed dropped today', async () => {
    const priceFeed: Schemas['PriceFeedToday'] = {
      ...{ opensAt: '2026-01-05T03:30:00Z', closesAt: '2026-01-05T18:00:00Z', staleAfterS: 10 },
      drops: ['2026-01-05T03:45:00Z'],
    }
    mockApi({ [HEALTH]: { ...health, priceFeed } })
    const first = renderPage(<DeskPage />)
    expect(
      await screen.findByRole('img', { name: 'Price feed from 09:00 to 09:30: dropped at 09:15' }),
    ).toBeInTheDocument()
    first.unmount()
    // a day without trading has no line, and an older backend sends no feed at all
    mockApi({
      [HEALTH]: { ...health, priceFeed: { ...priceFeed, opensAt: null, closesAt: null, drops: [] } },
    })
    renderPage(<DeskPage />)
    await screen.findByRole('region', { name: 'Summary' })
    expect(screen.queryByRole('img', { name: /^Price feed/ })).toBeNull()
  })

  it('puts the same thing many times on one line, which opens to its times and who did it', async () => {
    const times = ['2026-01-05T03:50:00Z', '2026-01-05T03:48:30Z']
    const calls = mockApi({
      [ACTIVITY]: day([
        group({ kind: 'alert', message: 'Prices stopped', count: 3, times }),
        group({ kind: 'stop_moved', message: 'Stop moved', actor: 'owner@example.test' }),
      ]),
    })
    renderPage(<DeskPage />)
    const alert = await screen.findByRole('button', { name: /Prices stopped/ })
    expect(alert).toHaveTextContent('09:20Prices stopped3 today')
    await userEvent.click(alert)
    expect(alert).toHaveAttribute('aria-expanded', 'true')
    expect(alert.closest('li')).toHaveTextContent('By the desk itself, at 09:20:00, 09:18:30 and 1 more.')
    const moved = screen.getByRole('button', { name: /Stop moved/ })
    await userEvent.click(moved)
    expect(moved.closest('li')).toHaveTextContent('By owner@example.test, at 09:20:00.')
    await userEvent.click(screen.getByRole('button', { name: 'By a person' }))
    await waitFor(() => {
      expect(calls.map((call) => call.url)).toContain('/api/v1/activity/day?who=people')
    })
  })

  it('goes back day by day, and to today again', async () => {
    mockApi({
      [ACTIVITY]: (url: string) =>
        url.includes('day=2026-01-02')
          ? { ...day([group({ message: 'Something older', count: 2 })]), day: '2026-01-02' }
          : day([], '2026-01-02'),
    })
    renderPage(<DeskPage />)
    expect(await screen.findByText('Nothing yet today.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show 2 Jan' }))
    expect(await screen.findByRole('button', { name: /Something older/ })).toHaveTextContent('2×')
    expect(screen.getByRole('heading', { name: 'What happened on 2 Jan' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back to today' }))
    expect(await screen.findByText('Nothing yet today.')).toBeInTheDocument()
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
    const silver = await screen.findByText('Silver')
    expect(silver.nextElementSibling).toHaveTextContent('1')
    expect(silver.parentElement).toHaveAttribute('title', 'Missing: 2 Jan 2026. End early: None.')
    expect(screen.getByText('Nifty 50 has no gaps.')).toBeInTheDocument()
  })

  it('says when nothing happened, and when something fails', async () => {
    mockApi({
      [HEALTH]: reply(500, { detail: 'no answer' }),
      [ACTIVITY]: day([]),
      'GET /api/v1/fyers/gaps': [],
    })
    renderPage(<DeskPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('no answer')
    expect(await screen.findByText('Nothing yet today.')).toBeInTheDocument()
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
})
