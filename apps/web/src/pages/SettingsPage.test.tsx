import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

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

describe('Settings', () => {
  it('has the display, the alerts, the risk limits and the broker, and nothing else', async () => {
    mockApi(routes())
    renderPage(<SettingsPage />)
    await screen.findByRole('group', { name: 'Time zone' })
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Display',
      'Alerts',
      'Risk limits',
      'Broker and market data',
    ])
  })

  it('sends every changed setting and applies the time zone and theme here at once', async () => {
    const calls = mockApi(
      routes({
        'PUT /api/settings': (_url: string, init?: RequestInit) =>
          (typeof init?.body === 'string' ? JSON.parse(init.body) : null) as unknown,
      }),
    )
    const user = userEvent.setup()
    renderPage(<SettingsPage />)
    await user.click(await pick('Time zone', 'UTC'))
    await user.click(await pick('Theme', 'Light'))
    await user.click(screen.getByRole('switch', { name: 'Telegram alerts' }))
    for (const name of ['Fills', 'Stops and exits', 'Warnings and pauses'])
      await user.click(screen.getByRole('switch', { name }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({
      display: { timezone: 'UTC', theme: 'light' },
      alerts: { telegram: true, telegram_fills: false, telegram_stops: false, telegram_limits: false },
    })
    expect(useDisplaySettings.getState().timeZone).toBe('UTC')
    expect(useDisplaySettings.getState().themePreference).toBe('light')
  })

  it('a refused save shows the reason and keeps the draft', async () => {
    mockApi(routes({ 'PUT /api/settings': reply(422, { detail: 'The settings were refused.' }) }))
    const user = userEvent.setup()
    renderPage(<SettingsPage />)
    await user.click(await pick('Time zone', 'India (IST)'))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText(/The settings were refused\./)).toBeInTheDocument()
    expect(await pick('Time zone', 'India (IST)')).toHaveAttribute('aria-pressed', 'true')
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
