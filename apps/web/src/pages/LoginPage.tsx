import { useQueryClient } from '@tanstack/react-query'
import { useState, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'

import { ErrorBanner } from '@desk/ui-kit'
import { keys, type User } from '../shared/queries'
import { api } from '@desk/api-client'
import './login.css'

const POINTS = [
  'See your open trades with live prices and P&L',
  'Close a trade, close part of it, or move its stop and target',
  'Close everything and pause for the day with one kill switch',
]

export function LoginPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const done = async (user: User) => {
    queryClient.setQueryData(keys.account, user)
    await navigate('/')
  }

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await done(await api<User>('/api/auth/login', { method: 'POST', json: { email, password } }))
    } catch (error) {
      setError(error)
    } finally {
      setBusy(false)
    }
  }

  const demo = async () => {
    setBusy(true)
    setError(null)
    try {
      await done(await api<User>('/api/auth/demo', { method: 'POST' }))
    } catch (error) {
      setError(error)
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
    const response = await api<{ message: string }>('/api/auth/forgot', { method: 'POST', json: { email } })
    setNotice(response.message)
  }

  return (
    <div className="login">
      <section aria-label="About the desk" className="login-about">
        <div className="login-brand">
          <div className="login-mark" aria-hidden="true">
            LT
          </div>
          <span>Live trade desk</span>
        </div>
        <h1 style={{ margin: 0, fontSize: 'clamp(26px, 3.2vw, 38px)', lineHeight: 1.15, maxWidth: 520 }}>
          Watch your strategies trade on paper, live.
        </h1>
        <p style={{ margin: 0, color: 'var(--text-2)', maxWidth: 520, lineHeight: 1.6 }}>
          Run your strategies at live market prices with paper money, and see every trade as it happens.
        </p>
        <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-2)', lineHeight: 1.9 }}>
          {POINTS.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <span className="chip" style={{ alignSelf: 'flex-start' }}>
          Paper trading only · Live market prices
        </span>
      </section>
      <section aria-label="Sign in" className="login-form">
        <form
          onSubmit={(event) => void submit(event)}
          className="panel stack"
          style={{ width: 'min(400px, 100%)', padding: 28 }}
        >
          <div className="stack" style={{ gap: 4 }}>
            <h2 style={{ margin: 0, fontSize: 22 }}>Sign in</h2>
            <span className="muted">Use your desk account to continue.</span>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              className="input"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
              }}
            />
          </div>
          <div className="field">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <label className="field-label" htmlFor="password">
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
              onChange={(event) => {
                setPassword(event.target.value)
              }}
            />
          </div>
          <ErrorBanner error={error} />
          {notice && <div className="notice">{notice}</div>}
          <button className="button" type="submit" disabled={busy}>
            Sign in
          </button>
          <div className="row" style={{ justifyContent: 'center' }}>
            <span className="muted">or</span>
          </div>
          <button className="button-secondary" type="button" onClick={() => void demo()} disabled={busy}>
            Open demo workspace
          </button>
          <span className="muted" style={{ textAlign: 'center' }}>
            You are signed out after 12 hours without activity.
          </span>
        </form>
      </section>
    </div>
  )
}
