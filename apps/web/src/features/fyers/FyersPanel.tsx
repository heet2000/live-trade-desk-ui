import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

import { ErrorBanner, Panel } from '@desk/ui-kit'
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
} from './fyers'

function Setup({ settings }: { settings: FyersStatus }) {
  const save = useSaveFyers()
  const [appId, setAppId] = useState(settings.appId ?? '')
  const [secret, setSecret] = useState('')
  const [redirect, setRedirect] = useState(settings.redirectUri ?? defaultRedirect(window.location.origin))
  return (
    <div className="stack" style={{ gap: 10 }}>
      <span className="nav-title">1 · Your broker’s API app</span>
      <div className="form-grid">
        <div className="field">
          <label className="field-label" htmlFor="fyers-app">
            App ID
          </label>
          <input
            id="fyers-app"
            className="input mono"
            value={appId}
            placeholder="XC4XXX67IM-100"
            onChange={(event) => {
              setAppId(event.target.value.trim())
            }}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="fyers-secret">
            Secret key
          </label>
          <input
            id="fyers-secret"
            className="input"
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
        </div>
        <div className="field" style={{ gridColumn: 'span 2' }}>
          <label className="field-label" htmlFor="fyers-redirect">
            Redirect URL (enter exactly this in your broker’s app settings)
          </label>
          <input
            id="fyers-redirect"
            className="input mono"
            value={redirect}
            onChange={(event) => {
              setRedirect(event.target.value.trim())
            }}
          />
        </div>
      </div>
      <ErrorBanner error={save.error} />
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="button-secondary"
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
        </button>
      </div>
    </div>
  )
}

function Login({ settings }: { settings: FyersStatus }) {
  const login = useFyersLogin()
  const paste = usePasteCode()
  const logout = useFyersLogout()
  const [code, setCode] = useState('')
  const ready = Boolean(settings.appId && settings.hasSecret && settings.redirectUri)
  return (
    <div className="stack" style={{ gap: 10 }}>
      <span className="nav-title">2 · Log in (once a day)</span>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="button"
          disabled={!ready || login.isPending}
          onClick={() => {
            login.mutate()
          }}
        >
          Log in to your broker{' '}
        </button>
        {settings.loggedIn && (
          <button
            type="button"
            className="button-secondary"
            disabled={logout.isPending}
            onClick={() => {
              logout.mutate()
            }}
          >
            Log out
          </button>
        )}
        <span className="muted">
          {settings.loggedIn
            ? `Logged in for ${settings.tokenDay ?? 'today'}. The login lasts until the end of the day.`
            : ready
              ? 'Opens your broker’s login page, then brings you back here.'
              : 'Save your App ID, secret key and redirect URL first.'}
        </span>
      </div>
      <details>
        <summary className="muted">Does your broker’s app use another redirect page?</summary>
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <input
            aria-label="Auth code, or the address your broker sent you to"
            className="input mono"
            style={{ flex: 1 }}
            value={code}
            placeholder="https://…?s=ok&auth_code=…  or the auth code"
            onChange={(event) => {
              setCode(event.target.value)
            }}
          />
          <button
            type="button"
            className="button-secondary"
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
          </button>
        </div>
      </details>
      <ErrorBanner error={login.error ?? paste.error ?? logout.error} />
    </div>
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
          <span className={`chip ${settings.loggedIn ? 'positive' : ''}`}>
            {settings.loggedIn ? 'logged in' : 'not logged in'}
          </span>
        )
      }
    >
      <div className="stack" style={{ gap: 16 }}>
        {notice && (
          <div className={notice.ok ? 'notice' : 'error'} role={notice.ok ? 'status' : 'alert'}>
            {notice.text}
          </div>
        )}
        <ErrorBanner error={query.error} />
        {settings && (
          <>
            <Setup key={`${settings.appId ?? ''}${settings.redirectUri ?? ''}`} settings={settings} />
            <Login settings={settings} />
            <Sync settings={settings} />
          </>
        )}
      </div>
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
    <div className="stack" style={{ gap: 10 }}>
      <span className="nav-title">3 · Keep price history up to date</span>
      <span className="muted">
        The desk keeps 1-minute candles of every symbol below in{' '}
        <span className="mono">{dataset?.folder ?? 'the data folder'}</span>. A new symbol gets all the
        history your broker has. After that, only the missing candles are added.
      </span>
      <div className="row" style={{ gap: 20 }}>
        <label className="row" style={{ gap: 8 }}>
          <input
            type="checkbox"
            checked={settings.autoSync}
            disabled={options.isPending}
            onChange={(event) => {
              options.mutate({ autoSync: event.target.checked, includeNifty500: settings.includeNifty500 })
            }}
          />
          Update indices and commodities automatically after each login and at{' '}
          {settings.syncTimes.join(' and ')} (India time)
        </label>
        <label className="row" style={{ gap: 8 }}>
          <input
            type="checkbox"
            checked={settings.includeNifty500}
            disabled={options.isPending}
            onChange={(event) => {
              options.mutate({ autoSync: settings.autoSync, includeNifty500: event.target.checked })
            }}
          />
          Include every Nifty 500 stock when I press Sync now
        </label>
      </div>
      <ErrorBanner error={options.error ?? now.error ?? datasets.error} />
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className={run?.status === 'failed' ? 'warn' : 'muted'} role="status">
          {run ? `${run.status}${run.current ? ` · ${run.current}` : ''} · ${run.message}` : 'No sync yet.'}
        </span>
        <button
          type="button"
          className="button-secondary"
          disabled={!settings.loggedIn || running || now.isPending}
          onClick={() => {
            now.mutate()
          }}
        >
          {running ? 'Syncing…' : 'Sync now'}
        </button>
      </div>
      {running && run.total > 0 && (
        <div className="bar" aria-label="Sync progress">
          <span style={{ width: `${String(Math.round((100 * run.done) / run.total))}%` }} />
        </div>
      )}
      {dataset && (
        <div className="table-wrap">
          <table className="data" aria-label="Data folder">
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
                  <td className="numeric">{dataset.last ?? '–'}</td>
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
                  <td className="numeric">–</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {behind.length > 0 && (
        <details>
          <summary className="muted">Nifty 500 stocks not up to date ({behind.length})</summary>
          <p className="mono muted" style={{ lineHeight: 1.7 }}>
            {behind
              .map((dataset) => `${dataset.name} (${STATE_LABEL[dataset.state] ?? dataset.state})`)
              .join(' · ')}
          </p>
        </details>
      )}
      {run?.failed.length ? (
        <details>
          <summary className="warn">Failed in the last sync ({run.failed.length})</summary>
          <ul className="muted" style={{ margin: 0 }}>
            {run.failed.map((failure) => (
              <li key={failure}>{failure}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  )
}
