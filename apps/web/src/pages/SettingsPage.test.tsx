import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useUi } from '../lib/ui'
import { reply } from '../test/utils'

import { mockApi, renderPage } from '../test/utils'
import { SettingsPage } from './SettingsPage'

const settings = {
  market_data: { source: 'replay', endpoint: '', has_api_key: false, replay_speed: 60, replay_from: null },
  streaming: { update_rate: 6, snapshot_cache_s: 5, msgpack: true, ws_compression: true },
  display: { timezone: 'America/New_York', theme: 'dark' },
  alerts: {
    telegram: false,
    telegram_fills: true,
    telegram_stops: true,
    telegram_limits: true,
    browser: false,
  },
  ai: { model: 'claude-sonnet-5-5', max_tokens: 8000, has_api_key: false },
}

describe('Settings · AI', () => {
  it('sends the Anthropic key once and never shows it again', async () => {
    const saved = { ...settings, ai: { ...settings.ai, model: 'claude-opus-5-5', has_api_key: true } }
    const calls = mockApi({
      'GET /api/settings': settings,
      'PUT /api/settings': saved,
      'GET /api/v1/broker-accounts': [],
      'GET /api/v1/fyers': null,
    })
    renderPage(<SettingsPage />)
    const key = await screen.findByLabelText('Anthropic API key')
    fireEvent.change(key, { target: { value: 'sk-ant-test' } })
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'claude-opus-5-5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => {
      expect(screen.getByLabelText('Anthropic API key')).toHaveValue('')
    })
    const put = calls.find((c) => c.method === 'PUT')
    expect(put?.body).toMatchObject({
      ai_api_key: 'sk-ant-test',
      ai: { model: 'claude-opus-5-5' },
      api_key: null,
    })
    expect(screen.getByLabelText('Anthropic API key')).toHaveAttribute(
      'placeholder',
      'Saved · enter a new key to replace it',
    )
  })

  it('leaves a saved key alone when the box is empty', async () => {
    const calls = mockApi({
      'GET /api/settings': settings,
      'PUT /api/settings': settings,
      'GET /api/v1/broker-accounts': [],
      'GET /api/v1/fyers': null,
    })
    renderPage(<SettingsPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }))
    await waitFor(() => {
      expect(calls.some((c) => c.method === 'PUT')).toBe(true)
    })
    expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({ ai_api_key: null })
  })
})

const routes = (extra: Record<string, unknown> = {}) => ({
  'GET /api/settings': settings,
  'GET /api/auth/me': { display_name: 'Desk owner' },
  'GET /api/v1/broker-accounts': [],
  'GET /api/v1/fyers': null,
  ...extra,
})

describe('Settings · saving', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends every changed setting and applies the time zone and theme here at once', async () => {
    const calls = mockApi(
      routes({
        'PUT /api/settings': (_u: string, init?: RequestInit) =>
          (typeof init?.body === 'string' ? JSON.parse(init.body) : null) as unknown,
      }),
    )
    const user = userEvent.setup()
    renderPage(<SettingsPage />)
    const group = async (name: string) => within(await screen.findByRole('group', { name }))

    await user.click((await group('Default replay speed')).getByRole('button', { name: '10x' }))
    fireEvent.change(screen.getByLabelText('Replay from'), { target: { value: '2025-01-02' } })
    await user.click((await group('Update rate')).getByRole('button', { name: '10 per second' }))
    await user.click((await group('Snapshot cache')).getByRole('button', { name: 'Off' }))
    await user.click(screen.getByRole('switch', { name: 'MessagePack payloads' }))
    await user.click(screen.getByRole('switch', { name: 'WebSocket compression' }))
    await user.click((await group('Time zone')).getByRole('button', { name: 'UTC' }))
    await user.click((await group('Theme')).getByRole('button', { name: 'Light' }))
    fireEvent.change(screen.getByLabelText('Answer size limit (tokens per call)'), {
      target: { value: '4000' },
    })
    await user.click(screen.getByRole('switch', { name: 'Telegram alerts' }))
    await user.click(screen.getByRole('switch', { name: 'Fills' }))
    await user.click(screen.getByRole('switch', { name: 'Stops and exits' }))
    await user.click(screen.getByRole('switch', { name: 'Limit events and kill switch' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(
      await screen.findByText('Saved. Streaming changes apply on the next connection.'),
    ).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({
      market_data: { source: 'replay', replay_speed: 10, replay_from: '2025-01-02' },
      streaming: { update_rate: 10, snapshot_cache_s: 0, msgpack: false, ws_compression: false },
      display: { timezone: 'UTC', theme: 'light' },
      alerts: { telegram: true, telegram_fills: false, telegram_stops: false, telegram_limits: false },
      ai: { max_tokens: 4000 },
      api_key: null,
    })
    expect(useUi.getState().tz).toBe('UTC')
    expect(useUi.getState().themePref).toBe('light')
  })

  it('the live API source shows the paper-only notice and its endpoint and key fields', async () => {
    const calls = mockApi(routes({ 'PUT /api/settings': settings }))
    const user = userEvent.setup()
    renderPage(<SettingsPage />)
    await user.click(
      within(await screen.findByRole('group', { name: 'Source' })).getByRole('button', {
        name: 'Live API (off)',
      }),
    )
    expect(screen.getByText(/Paper trading only\. A live feed is a plug-in point/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('API endpoint'), 'https://feed.example')
    await user.type(screen.getByLabelText('API key', { exact: true, selector: '#api-key' }), 'k-1')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => {
      expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({
        market_data: { source: 'live_api', endpoint: 'https://feed.example' },
        api_key: 'k-1',
      })
    })
  })

  it('a refused save shows the reason and keeps the draft', async () => {
    mockApi(
      routes({
        'PUT /api/settings': reply(422, {
          detail: { code: 'BAD_SETTINGS', message: 'Replay from is before the data.' },
        }),
      }),
    )
    const user = userEvent.setup()
    renderPage(<SettingsPage />)
    await user.click(
      within(await screen.findByRole('group', { name: 'Update rate' })).getByRole('button', {
        name: '4 per second',
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText(/Replay from is before the data\./)).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'Update rate' })).getByRole('button', {
        name: '4 per second',
      }),
    ).toHaveAttribute('aria-pressed', 'true')
  })

  it('tests the saved connection and shows the answer or the failure', async () => {
    let ok = true
    mockApi(
      routes({
        'POST /api/settings/test-connection': () =>
          ok
            ? { ok: true, message: 'Replay files found', latency_ms: 12.4 }
            : reply(502, { detail: { code: 'FEED_DOWN', message: 'No answer from the feed.' } }),
      }),
    )
    const user = userEvent.setup()
    renderPage(<SettingsPage />)
    await user.click(await screen.findByRole('button', { name: 'Test saved connection' }))
    expect(await screen.findByText('Replay files found · 12 ms')).toBeInTheDocument()
    ok = false
    await user.click(screen.getByRole('button', { name: 'Test saved connection' }))
    expect(await screen.findByText(/No answer from the feed\./)).toBeInTheDocument()
  })

  it('signs out and goes to the sign-in page', async () => {
    const calls = mockApi(routes({ 'POST /api/auth/logout': {} }))
    const user = userEvent.setup()
    renderPage(<SettingsPage />)
    expect(await screen.findByText('Desk owner')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByText('other page')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST' && c.url === '/api/auth/logout')).toBe(true)
  })

  it('browser alerts turn on only when the browser allows notifications', async () => {
    const perm = { value: 'default' as NotificationPermission }
    const requestPermission = vi.fn(() => {
      perm.value = 'granted'
      return Promise.resolve(perm.value)
    })
    vi.stubGlobal('Notification', {
      get permission() {
        return perm.value
      },
      requestPermission,
    })
    mockApi(routes())
    const user = userEvent.setup()
    renderPage(<SettingsPage />)
    const sw = await screen.findByRole('switch', { name: 'Browser notifications' })
    await user.click(sw)
    await waitFor(() => {
      expect(sw).toHaveAttribute('aria-checked', 'true')
    })
    expect(requestPermission).toHaveBeenCalledOnce()

    perm.value = 'denied'
    await user.click(sw)
    expect(sw).toHaveAttribute('aria-checked', 'false')
    await user.click(sw)
    expect(sw).toHaveAttribute('aria-checked', 'false')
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
