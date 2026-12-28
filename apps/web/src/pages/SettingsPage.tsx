import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'

import { api } from '@desk/api-client'
import { Button, ErrorBanner, Field, Loading, Panel, Segmented, Switch } from '@desk/ui-kit'
import { BrokerPanel } from '../features/fyers/BrokerPanel'
import { PriceHistoryPanel } from '../features/fyers/PriceHistoryPanel'
import { RiskPanel } from '../features/risk/RiskPanel'
import { PageTop } from '../shared/PageTop'
import { useMe, useSaveSettings, useSettings, type UserSettings } from '../shared/queries'
import './settings.css'

/** Every change on this page is saved at once. */
export function SettingsPage() {
  const settings = useSettings()
  return (
    <>
      <PageTop title="Settings" subtitle="Risk limits, broker, price history and display" />
      <div className="settings-columns">
        <div>
          <RiskPanel />
          <BrokerPanel />
        </div>
        <div>
          <PriceHistoryPanel />
          <ErrorBanner error={settings.error} />
          {settings.isPending && <Loading height={300} />}
          {settings.data && <Preferences settings={settings.data} />}
          <Account />
        </div>
      </div>
    </>
  )
}

const THEMES = [
  { value: 'system' as const, label: 'System' },
  { value: 'dark' as const, label: 'Dark' },
  { value: 'light' as const, label: 'Light' },
]
const TIME_ZONES = [
  { value: 'America/New_York' as const, label: 'New York' },
  { value: 'UTC' as const, label: 'UTC' },
  { value: 'Asia/Kolkata' as const, label: 'India' },
]
const ALERTS = [
  { name: 'telegram_fills' as const, label: 'Fills' },
  { name: 'telegram_stops' as const, label: 'Stops and exits' },
  { name: 'telegram_limits' as const, label: 'Warnings and pauses' },
]

function Preferences({ settings }: { settings: UserSettings }) {
  const save = useSaveSettings()
  const { display, alerts } = settings
  const setDisplay = (change: Partial<UserSettings['display']>) => {
    save.mutate({ ...settings, display: { ...display, ...change } })
  }
  const setAlerts = (change: Partial<UserSettings['alerts']>) => {
    save.mutate({ ...settings, alerts: { ...alerts, ...change } })
  }
  return (
    <>
      <ErrorBanner error={save.error} />
      <Panel title="Display">
        <Field label="Theme">
          <Segmented
            label="Theme"
            value={display.theme}
            options={THEMES}
            onChange={(theme) => {
              setDisplay({ theme })
            }}
          />
        </Field>
        <Field label="Time zone">
          <Segmented
            label="Time zone"
            value={display.timezone}
            options={TIME_ZONES}
            onChange={(timezone) => {
              setDisplay({ timezone })
            }}
          />
        </Field>
      </Panel>
      <Panel label="Alerts" className="alerts-panel">
        <Switch
          label="Telegram alerts"
          description="Set the bot token and chat id in the server’s .env file first."
          checked={alerts.telegram}
          onChange={(telegram) => {
            setAlerts({ telegram })
          }}
        />
        {alerts.telegram &&
          ALERTS.map(({ name, label }) => (
            <Switch
              key={name}
              label={label}
              checked={alerts[name]}
              onChange={(checked) => {
                setAlerts({ [name]: checked })
              }}
            />
          ))}
      </Panel>
    </>
  )
}

function Account() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const account = useMe()
  const signOut = useMutation({
    mutationFn: () => api('/api/auth/logout', { method: 'POST' }),
    onSuccess: async () => {
      queryClient.clear()
      await navigate('/login')
    },
  })
  return (
    <Panel label="Account">
      <div className="switch-row">
        <strong>{account.data?.display_name}</strong>
        <Button
          disabled={signOut.isPending}
          onClick={() => {
            signOut.mutate()
          }}
        >
          Sign out
        </Button>
      </div>
      <ErrorBanner error={signOut.error} />
    </Panel>
  )
}
