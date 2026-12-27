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
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const account = useMe()
  const signOut = async () => {
    await api('/api/auth/logout', { method: 'POST' })
    queryClient.clear()
    await navigate('/login')
  }
  const { setTimeZone, setTheme } = useUi()
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<unknown>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const display = draft.display
  const alerts = draft.alerts
  const patch = <Section extends keyof UserSettings>(
    section: Section,
    saved: Partial<UserSettings[Section]>,
  ) => {
    setDraft((values) => ({ ...values, [section]: { ...values[section], ...saved } }))
    setSaved(null)
  }

  const save = async () => {
    setError(null)
    try {
      const out = await api<UserSettings>('/api/settings', { method: 'PUT', json: draft })
      queryClient.setQueryData(keys.settings, out)
      setDraft(out)
      setTimeZone(out.display.timezone)
      setTheme(out.display.theme)
      setSaved('Saved.')
    } catch (error) {
      setError(error)
    }
  }

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Display, alerts and the FYERS login"
        actions={
          <>
            <span className="muted">{account.data?.display_name}</span>
            <button type="button" className="button-secondary" onClick={() => void signOut()}>
              <Ico name="signout" /> Sign out
            </button>
            <button type="button" className="button" onClick={() => void save()}>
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
      <div className="two-columns" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
        <Panel title="Display">
          <div className="field">
            <span className="field-label">Time zone</span>
            <Segmented
              label="Time zone"
              value={display.timezone}
              options={[
                { value: 'America/New_York' as const, label: 'New York (ET)' },
                { value: 'UTC' as const, label: 'UTC' },
                { value: 'Asia/Kolkata' as const, label: 'India (IST)' },
              ]}
              onChange={(value) => {
                patch('display', { timezone: value })
                setTimeZone(value)
              }}
            />
          </div>
          <div className="field">
            <span className="field-label">Theme</span>
            <Segmented
              label="Theme"
              value={display.theme}
              options={[
                { value: 'system' as const, label: 'System' },
                { value: 'dark' as const, label: 'Dark' },
                { value: 'light' as const, label: 'Light' },
              ]}
              onChange={(value) => {
                patch('display', { theme: value })
                setTheme(value)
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
            checked={alerts.telegram}
            onChange={(value) => {
              patch('alerts', { telegram: value })
            }}
          />
          {alerts.telegram && (
            <div style={{ paddingLeft: 16 }}>
              <Switch
                label="Fills"
                checked={alerts.telegram_fills}
                onChange={(value) => {
                  patch('alerts', { telegram_fills: value })
                }}
              />
              <Switch
                label="Stops and exits"
                checked={alerts.telegram_stops}
                onChange={(value) => {
                  patch('alerts', { telegram_stops: value })
                }}
              />
              <Switch
                label="Warnings and pauses"
                checked={alerts.telegram_limits}
                onChange={(value) => {
                  patch('alerts', { telegram_limits: value })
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
