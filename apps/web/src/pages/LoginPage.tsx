import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'

import { Button, Chip, ErrorBanner, Notice, Stack, TextField } from '@desk/ui-kit'
import { keys, type User } from '../shared/queries'
import { api, type Schemas } from '@desk/api-client'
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

  // an older backend has no such address (404): its demo is always on
  const options = useQuery({
    queryKey: ['sign-in options'],
    queryFn: () => api<Schemas['SignInOptions']>('/api/auth/options'),
    retry: false,
    staleTime: Infinity,
  })
  const hasDemo = !options.isPending && options.data?.demo !== false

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
    try {
      const answer = await api<{ message: string }>('/api/auth/forgot', { method: 'POST', json: { email } })
      setNotice(answer.message)
    } catch (error) {
      setError(error)
    }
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
        <h1>Watch your strategies trade on paper, live.</h1>
        <p>Run your strategies at live market prices with paper money, and see every trade as it happens.</p>
        <ul>
          {POINTS.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <Chip>Paper trading only · Live market prices</Chip>
      </section>
      <section aria-label="Sign in" className="login-form">
        <form onSubmit={(event) => void submit(event)} className="panel login-panel">
          <Stack gap="tiny">
            <h2 className="page-title">Sign in</h2>
            <span className="muted">Use your desk account to continue.</span>
          </Stack>
          <TextField
            label="Email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
            }}
          />
          <TextField
            label="Password"
            action={
              <Button kind="quiet" onClick={() => void forgot()}>
                Forgot password?
              </Button>
            }
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
            }}
          />
          <ErrorBanner error={error} />
          {notice && <Notice>{notice}</Notice>}
          <Button kind="primary" type="submit" disabled={busy}>
            Sign in
          </Button>
          {hasDemo && (
            <>
              <span className="muted login-center">or</span>
              <Button onClick={() => void demo()} disabled={busy}>
                Open demo workspace
              </Button>
            </>
          )}
          <span className="muted login-center">You are signed out after 12 hours without activity.</span>
        </form>
      </section>
    </div>
  )
}
