import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'

import { ErrorBanner, Ico, Loading, PageHeader, Panel, Segmented, Switch } from '@desk/ui-kit'
import { keys, useMe, useSettings, type UserSettings } from '../shared/queries'
import { api } from '@desk/api-client'
import { useUi } from '../lib/ui'
import { FyersPanel } from '../features/fyers/FyersPanel'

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
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<unknown>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const ds = draft.display
  const al = draft.alerts
  const patch = <K extends keyof UserSettings>(k: K, v: Partial<UserSettings[K]>) => {
    setDraft((d) => ({ ...d, [k]: { ...d[k], ...v } }))
    setSaved(null)
  }

  const save = async () => {
    setError(null)
    try {
      const out = await api<UserSettings>('/api/settings', { method: 'PUT', json: draft })
      qc.setQueryData(keys.settings, out)
      setDraft(out)
      setTz(out.display.timezone)
      setTheme(out.display.theme)
      setSaved('Saved.')
    } catch (err) {
      setError(err)
    }
  }

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Display, alerts and the FYERS login"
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
                label="Warnings and pauses"
                checked={al.telegram_limits}
                onChange={(v) => {
                  patch('alerts', { telegram_limits: v })
                }}
              />
            </div>
          )}
        </Panel>
      </div>
      <FyersPanel />
    </>
  )
}
