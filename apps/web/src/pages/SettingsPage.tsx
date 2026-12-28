import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'

import {
  Button,
  ErrorBanner,
  Field,
  Icon,
  Loading,
  Notice,
  PageHeader,
  Panel,
  Segmented,
  Switch,
} from '@desk/ui-kit'
import { keys, useMe, useSettings, type UserSettings } from '../shared/queries'
import { api } from '@desk/api-client'
import { useDisplaySettings } from '../lib/displaySettings'
import { FyersPanel } from '../features/fyers/FyersPanel'
import { RiskPanel } from '../features/risk/RiskPanel'
import './settings.css'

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
    try {
      await api('/api/auth/logout', { method: 'POST' })
    } catch (error) {
      setError(error) // still signed in
      return
    }
    queryClient.clear()
    await navigate('/login')
  }
  const { setTimeZone, setTheme } = useDisplaySettings()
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
        subtitle="Display, alerts, risk limits and your broker login"
        actions={
          <>
            <span className="muted">{account.data?.display_name}</span>
            <Button onClick={() => void signOut()}>
              <Icon name="signout" /> Sign out
            </Button>
            <Button kind="primary" onClick={() => void save()}>
              Save changes
            </Button>
          </>
        }
      />
      <ErrorBanner error={error} />
      {saved && <Notice>{saved}</Notice>}
      <div className="settings-panels">
        <Panel title="Display">
          <Field label="Time zone">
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
          </Field>
          <Field label="Theme">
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
          </Field>
          <span className="muted">
            The time zone only changes how times are shown. System follows your computer&apos;s light or dark
            setting.
          </span>
        </Panel>
        <Panel title="Alerts">
          <Switch
            label="Telegram alerts"
            description="Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in the server’s .env file"
            checked={alerts.telegram}
            onChange={(value) => {
              patch('alerts', { telegram: value })
            }}
          />
          {alerts.telegram && (
            <div className="settings-inset">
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
      <RiskPanel />
      <FyersPanel />
    </>
  )
}
