import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'

import { ErrorBanner, Ico, Loading, PageHeader, Panel, Segmented, Switch } from '@desk/ui-kit'
import { keys, useMe, useSettings, type UserSettings, type UserSettingsIn } from '../shared/queries'
import { api, type Schemas } from '@desk/api-client'
import { useUi } from '../lib/ui'
import { BrokersPanel } from '../features/brokers/BrokersPanel'
import { FyersPanel } from '../features/fyers/FyersPanel'

type Draft = UserSettings & { api_key: string; ai_api_key: string }

export function SettingsPage() {
  const settings = useSettings()
  if (!settings.data)
    return settings.isError ? <ErrorBanner error={settings.error} /> : <Loading height={400} />
  return <SettingsForm initial={settings.data} />
}

function SettingsForm({ initial }: { initial: UserSettings }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const me = useMe()
  const signOut = async () => {
    await api('/api/auth/logout', { method: 'POST' })
    qc.clear()
    await navigate('/login')
  }
  const { setTz, setTheme } = useUi()
  const [draft, setDraft] = useState<Draft>(() => ({ ...initial, api_key: '', ai_api_key: '' }))
  const [error, setError] = useState<unknown>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [test, setTest] = useState<string | null>(null)
  const md = draft.market_data
  const st = draft.streaming
  const ds = draft.display
  const al = draft.alerts
  const ai = draft.ai
  const patch = <K extends keyof UserSettings>(k: K, v: Partial<UserSettings[K]>) => {
    setDraft((d) => ({ ...d, [k]: { ...d[k], ...v } }))
    setSaved(null)
  }

  const save = async () => {
    setError(null)
    try {
      const body: UserSettingsIn = {
        market_data: draft.market_data,
        streaming: draft.streaming,
        display: draft.display,
        alerts: draft.alerts,
        ai: draft.ai,
        api_key: draft.api_key ? draft.api_key : null,
        ai_api_key: draft.ai_api_key ? draft.ai_api_key : null,
      }
      const out = await api<UserSettings>('/api/settings', { method: 'PUT', json: body })
      qc.setQueryData(keys.settings, out)
      setDraft({ ...out, api_key: '', ai_api_key: '' })
      setTz(out.display.timezone)
      setTheme(out.display.theme)
      setSaved('Saved. Streaming changes apply on the next connection.')
    } catch (err) {
      setError(err)
    }
  }

  const testConnection = async () => {
    setTest('Testing…')
    try {
      const r = await api<Schemas['ConnectionTest']>('/api/settings/test-connection', { method: 'POST' })
      setTest(r.message + (r.latency_ms != null ? ` · ${r.latency_ms.toFixed(0)} ms` : ''))
    } catch (err) {
      setTest(err instanceof Error ? err.message : 'Failed')
    }
  }

  const requestBrowserAlerts = async (on: boolean) => {
    if (on && 'Notification' in window && Notification.permission === 'default')
      await Notification.requestPermission()
    patch('alerts', { browser: on && 'Notification' in window && Notification.permission === 'granted' })
  }

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Data source, streaming and display preferences"
        actions={
          <>
            <span className="muted">{me.data?.display_name}</span>
            <button type="button" className="btn2" onClick={() => void signOut()}>
              <Ico name="signout" /> Sign out
            </button>
            <button type="button" className="btn" onClick={() => void save()}>
              Save changes
            </button>
          </>
        }
      />
      <ErrorBanner error={error} />
      {saved && (
        <div className="notice" role="status">
          {saved}
        </div>
      )}
      <div className="two-col" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
        <Panel
          title="Market data source"
          subtitle="The core engine reads from here and publishes events to the BFF."
        >
          <Segmented
            label="Source"
            value={md.source}
            options={[
              { value: 'replay', label: 'History replay' },
              { value: 'live_api', label: 'Live API (off)' },
            ]}
            onChange={(v) => {
              patch('market_data', { source: v })
            }}
          />
          {md.source === 'replay' ? (
            <>
              <div className="stack" style={{ gap: 4 }}>
                <span className="muted">Data</span>
                <span>Dukascopy XAU/USD BID · 1-minute candles · 2014-01-01 → latest file</span>
              </div>
              <div className="field">
                <span className="lbl">Default replay speed</span>
                <Segmented
                  label="Default replay speed"
                  value={md.replay_speed}
                  options={[1, 10, 60].map((v) => ({ value: v as 1 | 10 | 60, label: `${String(v)}x` }))}
                  onChange={(v) => {
                    patch('market_data', { replay_speed: v })
                  }}
                />
              </div>
              <div className="field">
                <label className="lbl" htmlFor="replay-from">
                  Replay from
                </label>
                <input
                  id="replay-from"
                  className="input num"
                  type="date"
                  min="2014-03-01"
                  value={md.replay_from ?? ''}
                  onChange={(e) => {
                    patch('market_data', { replay_from: e.target.value || null })
                  }}
                />
                <span className="muted">
                  Empty: about 90 days before the last candle. Changing it restarts the replay from that date
                  and clears the paper account's trades.
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="notice">
                Paper trading only. A live feed is a plug-in point that stays off until LIVE_TRADING_ENABLED
                is set on the server; no orders are ever sent to a broker.
              </div>
              <div className="field">
                <label className="lbl" htmlFor="endpoint">
                  API endpoint
                </label>
                <input
                  id="endpoint"
                  className="input"
                  value={md.endpoint}
                  placeholder="https://…"
                  onChange={(e) => {
                    patch('market_data', { endpoint: e.target.value })
                  }}
                />
              </div>
              <div className="field">
                <label className="lbl" htmlFor="api-key">
                  API key
                </label>
                <input
                  id="api-key"
                  className="input"
                  type="password"
                  autoComplete="off"
                  value={draft.api_key}
                  placeholder={md.has_api_key ? 'Saved · enter a new key to replace it' : ''}
                  onChange={(e) => {
                    setDraft({ ...draft, api_key: e.target.value })
                  }}
                />
                <span className="muted">Stored encrypted. Never sent to the browser after saving.</span>
              </div>
            </>
          )}
          <div className="row">
            <button type="button" className="btn2" onClick={() => void testConnection()}>
              Test saved connection
            </button>
            {test && (
              <span className="muted" role="status">
                {test}
              </span>
            )}
          </div>
        </Panel>
        <Panel title="Streaming · BFF" subtitle="How often the BFF pushes updates to this browser.">
          <div className="field">
            <span className="lbl">Update rate</span>
            <Segmented
              label="Update rate"
              value={st.update_rate}
              options={[4, 6, 10].map((v) => ({ value: v as 4 | 6 | 10, label: `${String(v)} per second` }))}
              onChange={(v) => {
                patch('streaming', { update_rate: v })
              }}
            />
          </div>
          <div className="field">
            <span className="lbl">Snapshot cache</span>
            <Segmented
              label="Snapshot cache"
              value={st.snapshot_cache_s}
              options={[
                { value: 0 as const, label: 'Off' },
                { value: 5 as const, label: '5 seconds' },
                { value: 30 as const, label: '30 seconds' },
              ]}
              onChange={(v) => {
                patch('streaming', { snapshot_cache_s: v })
              }}
            />
          </div>
          <Switch
            label="MessagePack payloads"
            description="Binary messages, decoded in a Web Worker"
            checked={st.msgpack}
            onChange={(v) => {
              patch('streaming', { msgpack: v })
            }}
          />
          <Switch
            label="WebSocket compression"
            description="Smaller messages on slow connections"
            checked={st.ws_compression}
            onChange={(v) => {
              patch('streaming', { ws_compression: v })
            }}
          />
        </Panel>
        <Panel title="Display">
          <div className="field">
            <span className="lbl">Time zone</span>
            <Segmented
              label="Time zone"
              value={ds.timezone}
              options={[
                { value: 'America/New_York' as const, label: 'New York (ET)' },
                { value: 'UTC' as const, label: 'UTC' },
                { value: 'Asia/Kolkata' as const, label: 'India (IST)' },
              ]}
              onChange={(v) => {
                patch('display', { timezone: v })
                setTz(v)
              }}
            />
          </div>
          <div className="field">
            <span className="lbl">Theme</span>
            <Segmented
              label="Theme"
              value={ds.theme}
              options={[
                { value: 'system' as const, label: 'System' },
                { value: 'dark' as const, label: 'Dark' },
                { value: 'light' as const, label: 'Light' },
              ]}
              onChange={(v) => {
                patch('display', { theme: v })
                setTheme(v)
              }}
            />
          </div>
          <span className="muted">
            All times are stored in UTC; this only changes how they are shown. System follows your
            computer&apos;s light or dark appearance.
          </span>
        </Panel>
        <Panel
          title="AI · Claude"
          subtitle="Reads strategy PDFs (Rule Review) and suggests changes on backtest reports, with your own Anthropic API key."
        >
          <div className="field">
            <label className="lbl" htmlFor="ai-key">
              Anthropic API key
            </label>
            <input
              id="ai-key"
              className="input"
              type="password"
              autoComplete="off"
              value={draft.ai_api_key}
              placeholder={ai.has_api_key ? 'Saved · enter a new key to replace it' : 'sk-ant-…'}
              onChange={(e) => {
                setDraft({ ...draft, ai_api_key: e.target.value })
              }}
            />
            <span className="muted">
              Stored encrypted. Never sent to the browser after saving. Without a key, PDF import is off and
              suggestions come from the sensitivity grid.
            </span>
          </div>
          <div className="field">
            <label className="lbl" htmlFor="ai-model">
              Model
            </label>
            <select
              id="ai-model"
              className="input"
              value={ai.model}
              onChange={(e) => {
                patch('ai', { model: e.target.value as UserSettings['ai']['model'] })
              }}
            >
              <option value="claude-sonnet-5-5">Claude Sonnet 5.5 (default)</option>
              <option value="claude-opus-5-5">Claude Opus 5.5 (most careful, costs more)</option>
              <option value="claude-haiku-5-5">Claude Haiku 5.5 (fastest, cheapest)</option>
            </select>
          </div>
          <div className="field">
            <label className="lbl" htmlFor="ai-tokens">
              Answer size limit (tokens per call)
            </label>
            <input
              id="ai-tokens"
              className="input"
              type="number"
              min={1000}
              max={32000}
              step={1000}
              value={ai.max_tokens}
              onChange={(e) => {
                patch('ai', { max_tokens: Number(e.target.value) })
              }}
            />
            <span className="muted">A cost limit: a PDF import uses one call.</span>
          </div>
        </Panel>
        <Panel title="Alerts">
          <Switch
            label="Telegram alerts"
            description="Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in the server .env"
            checked={al.telegram}
            onChange={(v) => {
              patch('alerts', { telegram: v })
            }}
          />
          {al.telegram && (
            <div style={{ paddingLeft: 16 }}>
              <Switch
                label="Fills"
                checked={al.telegram_fills}
                onChange={(v) => {
                  patch('alerts', { telegram_fills: v })
                }}
              />
              <Switch
                label="Stops and exits"
                checked={al.telegram_stops}
                onChange={(v) => {
                  patch('alerts', { telegram_stops: v })
                }}
              />
              <Switch
                label="Limit events and kill switch"
                checked={al.telegram_limits}
                onChange={(v) => {
                  patch('alerts', { telegram_limits: v })
                }}
              />
            </div>
          )}
          <Switch
            label="Browser notifications"
            description="Only while this tab is open"
            checked={al.browser}
            onChange={(v) => void requestBrowserAlerts(v)}
          />
        </Panel>
      </div>
      <FyersPanel />
      <BrokersPanel />
    </>
  )
}
