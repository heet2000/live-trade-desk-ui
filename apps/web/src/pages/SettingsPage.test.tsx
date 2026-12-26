import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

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
