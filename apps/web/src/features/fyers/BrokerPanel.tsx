import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

import { Button, Chip, ErrorBanner, Loading, Notice, Panel, Row, Stack, TextField } from '@desk/ui-kit'
import {
  defaultRedirect,
  useFyers,
  useFyersLogin,
  useFyersLogout,
  usePasteCode,
  useSaveFyers,
  type FyersStatus,
} from './fyersQueries'

/** The login to the broker, once a day. It only reads prices. */
export function BrokerPanel() {
  const query = useFyers()
  const settings = query.data
  return (
    <Panel
      title="Broker login"
      subtitle="The desk only reads prices. It cannot place an order; every trade stays on paper."
      actions={
        settings && (
          <Chip tone={settings.loggedIn ? 'positive' : 'warn'} dot>
            {settings.loggedIn ? 'Logged in until midnight' : 'Not logged in'}
          </Chip>
        )
      }
    >
      <LoginResult />
      <ErrorBanner error={query.error} />
      {query.isPending && <Loading />}
      {settings && <BrokerLogin settings={settings} />}
    </Panel>
  )
}

/** The broker login comes back with ?fyers=connected (or =error&message=…): show it once. */
function LoginResult() {
  const [params, setParams] = useSearchParams()
  const [result] = useState(() => ({ state: params.get('fyers'), message: params.get('message') }))
  useEffect(() => {
    if (params.get('fyers')) setParams({}, { replace: true })
  }, [params, setParams])
  if (!result.state) return null
  if (result.state === 'connected')
    return <Notice tone="positive">You are logged in to your broker for today.</Notice>
  return <ErrorBanner error={result.message ?? 'The broker login did not finish. Try again.'} />
}

function BrokerLogin({ settings }: { settings: FyersStatus }) {
  const login = useFyersLogin()
  const logout = useFyersLogout()
  const ready = Boolean(settings.appId && settings.hasSecret && settings.redirectUri)
  const [changing, setChanging] = useState(false)
  if (changing || !ready)
    return (
      <BrokerApp
        settings={settings}
        onDone={() => {
          setChanging(false)
        }}
        canCancel={ready}
      />
    )
  return (
    <>
      <div className="broker-fields">
        <TextField label="App ID" mono readOnly value={hidden(settings.appId ?? '')} />
        <TextField label="Secret key" mono readOnly value="Saved" />
        <TextField label="Redirect URL" mono readOnly value={settings.redirectUri ?? ''} />
      </div>
      <Row gap="small">
        <Button
          kind={settings.loggedIn ? 'secondary' : 'primary'}
          disabled={login.isPending}
          onClick={() => {
            login.mutate()
          }}
        >
          {settings.loggedIn ? 'Log in again' : 'Log in to your broker'}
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
        <Button
          onClick={() => {
            setChanging(true)
          }}
        >
          Change broker app
        </Button>
      </Row>
      <PasteCode />
      <ErrorBanner error={login.error ?? logout.error} />
    </>
  )
}

/** "••••••••••-100": enough to know which app it is. */
const hidden = (appId: string) => appId.replace(/^[^-]+/, (start) => '•'.repeat(start.length))

/** The app at the broker that the desk logs in with. The secret key can be written, and never comes back. */
function BrokerApp({
  settings,
  onDone,
  canCancel,
}: {
  settings: FyersStatus
  onDone: () => void
  canCancel: boolean
}) {
  const save = useSaveFyers()
  const [appId, setAppId] = useState(settings.appId ?? '')
  const [secret, setSecret] = useState('')
  const [redirect, setRedirect] = useState(settings.redirectUri ?? defaultRedirect(window.location.origin))
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate(
          { appId, redirectUri: redirect, secret: secret === '' ? null : secret },
          { onSuccess: onDone },
        )
      }}
    >
      <div className="broker-fields">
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
            settings.hasSecret ? 'Saved. Type a new one to replace it.' : 'From your broker’s API page'
          }
          onChange={(event) => {
            setSecret(event.target.value)
          }}
        />
        <TextField
          label="Redirect URL"
          note="Enter exactly this in your broker’s app settings."
          mono
          value={redirect}
          onChange={(event) => {
            setRedirect(event.target.value.trim())
          }}
        />
      </div>
      <ErrorBanner error={save.error} />
      <Row gap="small">
        <Button
          kind="primary"
          type="submit"
          disabled={save.isPending || !appId || !redirect || (!settings.hasSecret && !secret)}
        >
          Save broker app
        </Button>
        {canCancel && <Button onClick={onDone}>Cancel</Button>}
      </Row>
    </form>
  )
}

/** For an app whose redirect page is not this desk: the address that the broker opened, or the code in it. */
function PasteCode() {
  const paste = usePasteCode()
  const [code, setCode] = useState('')
  return (
    <details>
      <summary className="muted">Does your broker’s app use another redirect page?</summary>
      <form
        className="paste-code"
        onSubmit={(event) => {
          event.preventDefault()
          paste.mutate(code.trim(), {
            onSuccess: () => {
              setCode('')
            },
          })
        }}
      >
        <Stack gap="medium">
          <TextField
            label="Auth code, or the address your broker sent you to"
            mono
            value={code}
            placeholder="https://…?s=ok&auth_code=…"
            onChange={(event) => {
              setCode(event.target.value)
            }}
          />
          <Row>
            <Button type="submit" disabled={code.trim().length < 4 || paste.isPending}>
              Use code
            </Button>
          </Row>
          <ErrorBanner error={paste.error} />
        </Stack>
      </form>
    </details>
  )
}
