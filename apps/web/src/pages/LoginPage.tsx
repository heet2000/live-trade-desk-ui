import { useQueryClient } from '@tanstack/react-query'
import { useState, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'

import { ErrorBanner } from '@desk/ui-kit'
import { keys, type User } from '../shared/queries'
import { api } from '@desk/api-client'
import '../app/layout.css'

const POINTS = [
  'Live signals, positions and PnL from one snapshot plus small deltas',
  'Walk-forward backtests with costs, with their reports and PDFs',
  'Hard risk limits and a one-click kill switch',
]

export function LoginPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const done = async (user: User) => {
    qc.setQueryData(keys.me, user)
    await navigate('/')
  }

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await done(await api<User>('/api/auth/login', { method: 'POST', json: { email, password } }))
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  const demo = async () => {
    setBusy(true)
    setError(null)
    try {
      await done(await api<User>('/api/auth/demo', { method: 'POST' }))
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  const forgot = async () => {
    setError(null)
    if (!email) {
      setNotice('Enter your email first.')
      return
    }
    const res = await api<{ message: string }>('/api/auth/forgot', { method: 'POST', json: { email } })
    setNotice(res.message)
  }

  return (
    <div className="app" style={{ alignItems: 'stretch' }}>
      <section
        aria-label="About the desk"
        style={{
          flex: '1 1 420px',
          padding: 'clamp(24px, 6vw, 72px)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 24,
          background: 'var(--bg-sidebar)',
          borderRight: '1px solid var(--border)',
        }}
      >
        <div className="brand" style={{ padding: 0 }}>
          <div className="brand-mark" aria-hidden="true">
            Au
          </div>
          <span style={{ fontWeight: 600, fontSize: 16 }}>XAU/USD Desk</span>
        </div>
        <h1 style={{ margin: 0, fontSize: 'clamp(26px, 3.2vw, 38px)', lineHeight: 1.15, maxWidth: 520 }}>
          Run, test and monitor your gold strategies from one desk.
        </h1>
        <p style={{ margin: 0, color: 'var(--text-2)', maxWidth: 520, lineHeight: 1.6 }}>
          A Python strategy engine, a BFF that streams only what each screen needs, and a React dashboard that
          stays fast at 60x replay.
        </p>
        <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-2)', lineHeight: 1.9 }}>
          {POINTS.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <span className="chip" style={{ alignSelf: 'flex-start' }}>
          Paper trading only · Dukascopy history replay
        </span>
      </section>
      <section
        aria-label="Sign in"
        style={{
          flex: '1 1 380px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <form
          onSubmit={(e) => void submit(e)}
          className="panel stack"
          style={{ width: 'min(400px, 100%)', padding: 28 }}
        >
          <div className="stack" style={{ gap: 4 }}>
            <h2 style={{ margin: 0, fontSize: 22 }}>Sign in</h2>
            <span className="muted">Use your desk account to continue.</span>
          </div>
          <div className="field">
            <label className="lbl" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              className="input"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
              }}
            />
          </div>
          <div className="field">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <label className="lbl" htmlFor="password">
                Password
              </label>
              <button
                type="button"
                onClick={() => void forgot()}
                style={{
                  background: 'none',
                  border: 0,
                  color: 'var(--text-2)',
                  cursor: 'pointer',
                  fontSize: 12,
                }}
              >
                Forgot password?
              </button>
            </div>
            <input
              id="password"
              className="input"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
              }}
            />
          </div>
          <ErrorBanner error={error} />
          {notice && <div className="notice">{notice}</div>}
          <button className="btn" type="submit" disabled={busy}>
            Sign in
          </button>
          <div className="row" style={{ justifyContent: 'center' }}>
            <span className="muted">or</span>
          </div>
          <button className="btn2" type="button" onClick={() => void demo()} disabled={busy}>
            Open demo workspace
          </button>
          <span className="muted" style={{ textAlign: 'center' }}>
            Sessions expire after 12 hours of inactivity.
          </span>
        </form>
      </section>
    </div>
  )
}
