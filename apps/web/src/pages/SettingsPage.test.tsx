import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { useDisplaySettings } from '../lib/displaySettings'
import { mockApi, renderPage, reply } from '../test/mockPage'
import { SettingsPage } from './SettingsPage'

const settings = {
  display: { timezone: 'America/New_York', theme: 'dark' },
  alerts: { telegram: false, telegram_fills: true, telegram_stops: true, telegram_limits: true },
}

const routes = (extra: Record<string, unknown> = {}) => ({
  'GET /api/settings': settings,
  'GET /api/auth/me': { display_name: 'Desk owner' },
  'GET /api/v1/fyers': null,
  ...extra,
})

const pick = async (group: string, button: string) =>
  within(await screen.findByRole('group', { name: group })).getByRole('button', { name: button })

/** The backend answers with what it is sent. */
const echo = (_url: string, init?: RequestInit) =>
  (typeof init?.body === 'string' ? JSON.parse(init.body) : null) as unknown
const saves = (calls: ReturnType<typeof mockApi>) =>
  calls.filter((call) => call.method === 'PUT').map((call) => call.body)

beforeEach(() => {
  useDisplaySettings.setState({ timeZone: 'America/New_York', themePreference: 'dark' })
})

describe('Settings', () => {
  it('has the risk limits, the broker, the price history and the display', async () => {
    mockApi(routes())
    renderPage(<SettingsPage />)
    await screen.findByRole('group', { name: 'Time zone' })
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Risk limits',
      'Broker login',
      'Price history',
      'Display',
    ])
    expect(screen.getByRole('region', { name: 'Alerts' })).toBeInTheDocument()
  })

  it('saves each change at once, and applies the time zone and theme here', async () => {
    const calls = mockApi(routes({ 'PUT /api/settings': echo }))
    const user = userEvent.setup()
    renderPage(<SettingsPage />)
    await user.click(await pick('Time zone', 'UTC'))
    await waitFor(() => {
      expect(saves(calls)).toEqual([{ ...settings, display: { timezone: 'UTC', theme: 'dark' } }])
    })
    await user.click(await pick('Theme', 'Light'))
    expect(screen.queryByRole('switch', { name: 'Fills' })).toBeNull() // only with the alerts on
    await user.click(screen.getByRole('switch', { name: 'Telegram alerts' }))
    await user.click(await screen.findByRole('switch', { name: 'Fills' }))
    await waitFor(() => {
      expect(saves(calls)).toHaveLength(4)
    })
    expect(saves(calls).at(-1)).toEqual({
      display: { timezone: 'UTC', theme: 'light' },
      alerts: { ...settings.alerts, telegram: true, telegram_fills: false },
    })
    expect(useDisplaySettings.getState()).toMatchObject({ timeZone: 'UTC', themePreference: 'light' })
  })

  it('two quick changes are both kept, and sent one after the other', async () => {
    let answerFirst: () => void = () => undefined
    const first = new Promise<void>((resolve) => {
      answerFirst = resolve
    })
    const calls = mockApi(
      routes({
        'PUT /api/settings': async (url: string, init?: RequestInit) => {
          await first
          return echo(url, init)
        },
      }),
    )
    const user = userEvent.setup()
    renderPage(<SettingsPage />)
    await user.click(await pick('Time zone', 'UTC'))
    await waitFor(async () => {
      expect(await pick('Time zone', 'UTC')).toHaveAttribute('aria-pressed', 'true') // before the answer
    })
    await user.click(await pick('Theme', 'Light'))
    expect(saves(calls)).toHaveLength(1)
    answerFirst()
    await waitFor(() => {
      expect(saves(calls).at(-1)).toMatchObject({ display: { timezone: 'UTC', theme: 'light' } })
    })
  })

  it('a refused change shows the reason and goes back to what is saved', async () => {
    mockApi(routes({ 'PUT /api/settings': reply(422, { detail: 'The settings were refused.' }) }))
    const user = userEvent.setup()
    renderPage(<SettingsPage />)
    await user.click(await pick('Time zone', 'India'))
    expect(await screen.findByText(/The settings were refused\./)).toBeInTheDocument()
    expect(await pick('Time zone', 'New York')).toHaveAttribute('aria-pressed', 'true')
    expect(useDisplaySettings.getState().timeZone).toBe('America/New_York')
  })

  it('signs out and goes to the sign-in page', async () => {
    const calls = mockApi(routes({ 'POST /api/auth/logout': {} }))
    const user = userEvent.setup()
    renderPage(<SettingsPage />)
    expect(await screen.findByText('Desk owner')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByText('other page')).toBeInTheDocument()
    await waitFor(() => {
      expect(calls.some((call) => call.method === 'POST' && call.url === '/api/auth/logout')).toBe(true)
    })
  })

  it('stays here and says so when signing out fails', async () => {
    mockApi(routes({ 'POST /api/auth/logout': reply(500, { detail: 'not now' }) }))
    renderPage(<SettingsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    expect(await screen.findByText('not now')).toBeInTheDocument()
    expect(screen.queryByText('other page')).toBeNull()
  })

  it('says why the settings could not be loaded', async () => {
    mockApi({
      'GET /api/settings': reply(500, {
        detail: { code: 'DB_DOWN', message: 'The database is not reachable.' },
      }),
    })
    renderPage(<SettingsPage />)
    expect(await screen.findByText(/The database is not reachable\./)).toBeInTheDocument()
  })
})
