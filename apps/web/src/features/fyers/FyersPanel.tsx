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

function Setup({ s }: { s: FyersStatus }) {
  const save = useSaveFyers()
  const [appId, setAppId] = useState(s.appId ?? '')
  const [secret, setSecret] = useState('')
  const [redirect, setRedirect] = useState(s.redirectUri ?? defaultRedirect(window.location.origin))
  return (
    <div className="stack" style={{ gap: 10 }}>
      <span className="nav-title">1 · Your FYERS API app</span>
      <div className="lc-grid">
        <div className="field">
          <label className="lbl" htmlFor="fy-app">
            App ID
          </label>
          <input
            id="fy-app"
            className="input mono"
            value={appId}
            placeholder="XC4XXX67IM-100"
            onChange={(e) => {
              setAppId(e.target.value.trim())
            }}
          />
        </div>
        <div className="field">
          <label className="lbl" htmlFor="fy-secret">
            Secret key
          </label>
          <input
            id="fy-secret"
            className="input"
            type="password"
            autoComplete="off"
            value={secret}
            placeholder={
              s.hasSecret ? 'Saved · enter a new one to replace it' : 'from the FYERS API dashboard'
            }
            onChange={(e) => {
              setSecret(e.target.value)
            }}
          />
        </div>
        <div className="field" style={{ gridColumn: 'span 2' }}>
          <label className="lbl" htmlFor="fy-redirect">
            Redirect URL (set exactly this in your FYERS app)
          </label>
          <input
            id="fy-redirect"
            className="input mono"
            value={redirect}
            onChange={(e) => {
              setRedirect(e.target.value.trim())
            }}
          />
        </div>
      </div>
      <ErrorBanner error={save.error} />
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="btn2"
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
          Save FYERS app
        </button>
      </div>
    </div>
  )
}

function Login({ s }: { s: FyersStatus }) {
  const login = useFyersLogin()
  const paste = usePasteCode()
  const logout = useFyersLogout()
  const [code, setCode] = useState('')
  const ready = Boolean(s.appId && s.hasSecret && s.redirectUri)
  return (
    <div className="stack" style={{ gap: 10 }}>
      <span className="nav-title">2 · Log in (once a day)</span>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn"
          disabled={!ready || login.isPending}
          onClick={() => {
            login.mutate()
          }}
        >
          Log in to FYERS
        </button>
        {s.loggedIn && (
          <button
            type="button"
            className="btn2"
            disabled={logout.isPending}
            onClick={() => {
              logout.mutate()
            }}
          >
            Log out
          </button>
        )}
        <span className="muted">
          {s.loggedIn
            ? `Logged in for ${s.tokenDay ?? 'today'}. FYERS logins last until the end of the day.`
            : ready
              ? 'Opens the FYERS login page, then comes back here.'
              : 'Save your App ID, secret key and redirect URL first.'}
        </span>
      </div>
      <details>
        <summary className="muted">Your FYERS app uses another redirect page?</summary>
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <input
            aria-label="Auth code or the address FYERS sent you to"
            className="input mono"
            style={{ flex: 1 }}
            value={code}
            placeholder="https://…?s=ok&auth_code=…  or the auth code"
            onChange={(e) => {
              setCode(e.target.value)
            }}
          />
          <button
            type="button"
            className="btn2"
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

/** Settings → Market data · FYERS: read-only candles for MCX and NSE instruments. */
export function FyersPanel() {
  const q = useFyers()
  const [params, setParams] = useSearchParams()
  // the FYERS callback comes back with ?fyers=connected (or =error&message=…): show it once
  const [notice] = useState<{ ok: boolean; text: string } | null>(() => {
    const result = params.get('fyers')
    if (!result) return null
    return result === 'connected'
      ? { ok: true, text: 'Logged in to FYERS for today.' }
      : { ok: false, text: params.get('message') ?? 'The FYERS login did not complete.' }
  })
  useEffect(() => {
    if (params.get('fyers')) setParams({}, { replace: true })
  }, [params, setParams])
  const s = q.data
  return (
    <Panel
      title="Market data · FYERS"
      subtitle="Read-only: candles and prices for MCX and NSE. Nothing here can place an order; trades stay on paper."
      actions={
        s && (
          <span className={`chip ${s.loggedIn ? 'pos' : ''}`}>
            {s.loggedIn ? 'logged in' : 'not logged in'}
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
        <ErrorBanner error={q.error} />
        {s && (
          <>
            <Setup key={`${s.appId ?? ''}${s.redirectUri ?? ''}`} s={s} />
            <Login s={s} />
            <Sync s={s} />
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

function Sync({ s }: { s: FyersStatus }) {
  const run = s.sync
  const running = run?.status === 'queued' || run?.status === 'running'
  const ds = useFyersDatasets(running)
  const opts = useSyncOptions()
  const now = useSyncNow()
  const d = ds.data
  const behind = (d?.nifty500 ?? []).filter((x) => x.state !== 'current')
  return (
    <div className="stack" style={{ gap: 10 }}>
      <span className="nav-title">3 · Keep the data folder up to date</span>
      <span className="muted">
        Every symbol below is kept as a 1-minute CSV in{' '}
        <span className="mono">{d?.folder ?? 'the data folder'}</span>: a missing one gets all the history
        FYERS has, one that is behind gets the candles since its last day, one that is up to date is skipped.
      </span>
      <div className="row" style={{ gap: 20 }}>
        <label className="row" style={{ gap: 8 }}>
          <input
            type="checkbox"
            checked={s.autoSync}
            disabled={opts.isPending}
            onChange={(e) => {
              opts.mutate({ autoSync: e.target.checked, includeNifty500: s.includeNifty500 })
            }}
          />
          Update the indices, GOLDM, GOLDPETAL, SILVER and crude oil by themselves after each login and at{' '}
          {s.syncTimes.join(' and ')} (India time)
        </label>
        <label className="row" style={{ gap: 8 }}>
          <input
            type="checkbox"
            checked={s.includeNifty500}
            disabled={opts.isPending}
            onChange={(e) => {
              opts.mutate({ autoSync: s.autoSync, includeNifty500: e.target.checked })
            }}
          />
          Sync now also downloads every Nifty 500 stock
        </label>
      </div>
      <ErrorBanner error={opts.error ?? now.error ?? ds.error} />
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className={run?.status === 'failed' ? 'warn' : 'muted'} role="status">
          {run ? `${run.status}${run.current ? ` · ${run.current}` : ''} · ${run.message}` : 'No sync yet.'}
        </span>
        <button
          type="button"
          className="btn2"
          disabled={!s.loggedIn || running || now.isPending}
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
      {d && (
        <div className="table-wrap">
          <table className="data" aria-label="Data folder">
            <thead>
              <tr>
                <th>Symbol</th>
                <th>What</th>
                <th>State</th>
                <th>Newest candle (IST)</th>
              </tr>
            </thead>
            <tbody>
              {d.base.map((x) => (
                <tr key={x.name}>
                  <td className="mono">{x.name}</td>
                  <td>{x.description}</td>
                  <td className={x.state === 'current' ? 'pos' : 'warn'}>{STATE_LABEL[x.state]}</td>
                  <td className="num">{x.last ?? '–'}</td>
                </tr>
              ))}
              {s.includeNifty500 && (
                <tr>
                  <td className="mono">NIFTY 500</td>
                  <td>
                    {d.nifty500.length ? `${String(d.nifty500.length)} stocks` : 'list not downloaded yet'}
                  </td>
                  <td className={behind.length ? 'warn' : 'pos'}>
                    {d.nifty500.length
                      ? `${String(d.nifty500Counts.current ?? 0)} up to date · ${String(behind.length)} to do`
                      : '–'}
                  </td>
                  <td className="num">–</td>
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
            {behind.map((x) => `${x.name} (${STATE_LABEL[x.state] ?? x.state})`).join(' · ')}
          </p>
        </details>
      )}
      {run?.failed.length ? (
        <details>
          <summary className="warn">Failed in the last sync ({run.failed.length})</summary>
          <ul className="muted" style={{ margin: 0 }}>
            {run.failed.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  )
}
