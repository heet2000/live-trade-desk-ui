import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

import {
  Button,
  Checkbox,
  Chip,
  DataTable,
  ErrorBanner,
  Notice,
  Panel,
  ProgressBar,
  Row,
  Stack,
  TextField,
} from '@desk/ui-kit'
import {
  defaultRedirect,
  useFyers,
  useFyersLogin,
  useFyersLogout,
  usePasteCode,
  useSaveFyers,
  type FyersStatus,
  useFyersDatasets,
  useSyncOptions,
  useSyncNow,
} from './fyersQueries'

function Setup({ settings }: { settings: FyersStatus }) {
  const save = useSaveFyers()
  const [appId, setAppId] = useState(settings.appId ?? '')
  const [secret, setSecret] = useState('')
  const [redirect, setRedirect] = useState(settings.redirectUri ?? defaultRedirect(window.location.origin))
  return (
    <section className="stack step">
      <h3 className="step-title">1 · Your broker’s API app</h3>
      <div className="form-grid">
        <TextField
          label="App ID"
          mono
          value={appId}
          placeholder="XC4XXX67IM-100"
          onChange={(event) => {
            setAppId(event.target.value.trim())
          }}
        />
        <TextField
          label="Secret key"
          type="password"
          autoComplete="off"
          value={secret}
          placeholder={
            settings.hasSecret ? 'Saved. Enter a new one to replace it.' : 'From your broker’s API page'
          }
          onChange={(event) => {
            setSecret(event.target.value)
          }}
        />
        <TextField
          label="Redirect URL (enter exactly this in your broker’s app settings)"
          mono
          value={redirect}
          onChange={(event) => {
            setRedirect(event.target.value.trim())
          }}
        />
      </div>
      <ErrorBanner error={save.error} />
      <div className="step-actions">
        <Button
          disabled={save.isPending || !appId || !redirect}
          onClick={() => {
            save.mutate(
              { appId, redirectUri: redirect, secret: secret === '' ? null : secret },
              {
                onSuccess: () => {
                  setSecret('')
                },
              },
            )
          }}
        >
          Save broker app
        </Button>
      </div>
    </section>
  )
}

function Login({ settings }: { settings: FyersStatus }) {
  const login = useFyersLogin()
  const paste = usePasteCode()
  const logout = useFyersLogout()
  const [code, setCode] = useState('')
  const ready = Boolean(settings.appId && settings.hasSecret && settings.redirectUri)
  return (
    <section className="stack step">
      <h3 className="step-title">2 · Log in (once a day)</h3>
      <Row gap="small">
        <Button
          kind="primary"
          disabled={!ready || login.isPending}
          onClick={() => {
            login.mutate()
          }}
        >
          Log in to your broker{' '}
        </Button>
        {settings.loggedIn && (
          <Button
            disabled={logout.isPending}
            onClick={() => {
              logout.mutate()
            }}
          >
            Log out
          </Button>
        )}
        <span className="muted">
          {settings.loggedIn
            ? `Logged in for ${settings.tokenDay ?? 'today'}. The login lasts until the end of the day.`
            : ready
              ? 'Opens your broker’s login page, then brings you back here.'
              : 'Save your App ID, secret key and redirect URL first.'}
        </span>
      </Row>
      <details>
        <summary className="muted">Does your broker’s app use another redirect page?</summary>
        <div className="step-code">
          <input
            aria-label="Auth code, or the address your broker sent you to"
            className="input mono"
            value={code}
            placeholder="https://…?s=ok&auth_code=…  or the auth code"
            onChange={(event) => {
              setCode(event.target.value)
            }}
          />
          <Button
            disabled={!ready || code.trim().length < 4 || paste.isPending}
            onClick={() => {
              paste.mutate(code.trim(), {
                onSuccess: () => {
                  setCode('')
                },
              })
            }}
          >
            Use code
          </Button>
        </div>
      </details>
      <ErrorBanner error={login.error ?? paste.error ?? logout.error} />
    </section>
  )
}

/** Settings → Broker and market data: the daily login and read-only candles. */
export function FyersPanel() {
  const query = useFyers()
  const [params, setParams] = useSearchParams()
  // the broker login comes back with ?fyers=connected (or =error&message=…): show it once
  const [notice] = useState<{ ok: boolean; text: string } | null>(() => {
    const result = params.get('fyers')
    if (!result) return null
    return result === 'connected'
      ? { ok: true, text: 'You are logged in to your broker for today.' }
      : { ok: false, text: params.get('message') ?? 'The broker login did not finish. Try again.' }
  })
  useEffect(() => {
    if (params.get('fyers')) setParams({}, { replace: true })
  }, [params, setParams])
  const settings = query.data
  return (
    <Panel
      title="Broker and market data"
      subtitle="Your broker sends the candles and live prices. The desk only reads them and cannot place an order; every trade stays on paper."
      actions={
        settings && (
          <Chip tone={settings.loggedIn ? 'positive' : undefined}>
            {settings.loggedIn ? 'logged in' : 'not logged in'}
          </Chip>
        )
      }
    >
      <Stack>
        {notice && (notice.ok ? <Notice>{notice.text}</Notice> : <ErrorBanner error={notice.text} />)}
        <ErrorBanner error={query.error} />
        {settings && (
          <>
            <Setup key={`${settings.appId ?? ''}${settings.redirectUri ?? ''}`} settings={settings} />
            <Login settings={settings} />
            <Sync settings={settings} />
          </>
        )}
      </Stack>
    </Panel>
  )
}

const STATE_LABEL: Record<string, string> = {
  current: 'up to date',
  stale: 'behind',
  partial: 'history incomplete',
  missing: 'not downloaded',
}

function Sync({ settings }: { settings: FyersStatus }) {
  const run = settings.sync
  const running = run?.status === 'queued' || run?.status === 'running'
  const datasets = useFyersDatasets(running)
  const options = useSyncOptions()
  const now = useSyncNow()
  const dataset = datasets.data
  const behind = (dataset?.nifty500 ?? []).filter((dataset) => dataset.state !== 'current')
  return (
    <section className="stack step">
      <h3 className="step-title">3 · Keep price history up to date</h3>
      <span className="muted">
        The desk keeps 1-minute candles of every symbol below in{' '}
        <span className="mono">{dataset?.folder ?? 'the data folder'}</span>. A new symbol gets all the
        history your broker has. After that, only the missing candles are added.
      </span>
      <Row gap="huge">
        <Checkbox
          checked={settings.autoSync}
          disabled={options.isPending}
          onChange={(checked) => {
            options.mutate({ autoSync: checked, includeNifty500: settings.includeNifty500 })
          }}
        >
          Update indices and commodities automatically after each login and at{' '}
          {settings.syncTimes.join(' and ')} (India time)
        </Checkbox>
        <Checkbox
          checked={settings.includeNifty500}
          disabled={options.isPending}
          onChange={(checked) => {
            options.mutate({ autoSync: settings.autoSync, includeNifty500: checked })
          }}
        >
          Include every Nifty 500 stock when I press Sync now
        </Checkbox>
      </Row>
      <ErrorBanner error={options.error ?? now.error ?? datasets.error} />
      <Row spread>
        <span className={run?.status === 'failed' ? 'warn' : 'muted'} role="status">
          {run ? `${run.status}${run.current ? ` · ${run.current}` : ''} · ${run.message}` : 'No sync yet.'}
        </span>
        <Button
          disabled={!settings.loggedIn || running || now.isPending}
          onClick={() => {
            now.mutate()
          }}
        >
          {running ? 'Syncing…' : 'Sync now'}
        </Button>
      </Row>
      {running && run.total > 0 && <ProgressBar label="Sync progress" done={run.done} total={run.total} />}
      {dataset && (
        <DataTable label="Data folder">
          <thead>
            <tr>
              <th>Symbol</th>
              <th>Description</th>
              <th>State</th>
              <th>Newest candle (IST)</th>
            </tr>
          </thead>
          <tbody>
            {dataset.base.map((dataset) => (
              <tr key={dataset.name}>
                <td className="mono">{dataset.name}</td>
                <td>{dataset.description}</td>
                <td className={dataset.state === 'current' ? 'positive' : 'warn'}>
                  {STATE_LABEL[dataset.state]}
                </td>
                <td className="number">{dataset.last ?? '–'}</td>
              </tr>
            ))}
            {settings.includeNifty500 && (
              <tr>
                <td className="mono">NIFTY 500</td>
                <td>
                  {dataset.nifty500.length
                    ? `${String(dataset.nifty500.length)} stocks`
                    : 'list not downloaded yet'}
                </td>
                <td className={behind.length ? 'warn' : 'positive'}>
                  {dataset.nifty500.length
                    ? `${String(dataset.nifty500Counts.current ?? 0)} up to date · ${String(behind.length)} to do`
                    : '–'}
                </td>
                <td className="number">–</td>
              </tr>
            )}
          </tbody>
        </DataTable>
      )}
      {behind.length > 0 && (
        <details>
          <summary className="muted">Nifty 500 stocks not up to date ({behind.length})</summary>
          <p className="mono muted">
            {behind
              .map((dataset) => `${dataset.name} (${STATE_LABEL[dataset.state] ?? dataset.state})`)
              .join(' · ')}
          </p>
        </details>
      )}
      {run?.failed.length ? (
        <details>
          <summary className="warn">Failed in the last sync ({run.failed.length})</summary>
          <ul className="muted">
            {run.failed.map((failure) => (
              <li key={failure}>{failure}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  )
}
