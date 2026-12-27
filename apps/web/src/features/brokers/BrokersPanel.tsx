import { useState } from 'react'

import { ErrorBanner, Panel } from '@desk/ui-kit'
import { dateTime } from '@desk/ui-kit/format'
import { useUi } from '../../lib/ui'
import { useBrokerStatus } from '../../shared/broker'
import { useRegistry } from '../../shared/registry'
import {
  toAccount,
  useAddAccount,
  useBrokerAccounts,
  useCheckAccount,
  useDeleteAccount,
  useTestDay,
  type DayReplay,
} from './brokers'

const EMPTY = {
  label: '',
  broker: 'sandbox',
  mode: 'test' as 'test' | 'live',
  staticIp: '',
  algoId: '',
  apiKey: '',
  apiSecret: '',
}

function DayResult({ d }: { d: DayReplay }) {
  return (
    <div className={d.matched ? 'pos' : 'warn'} role="status" aria-label="Test day">
      Test day {d.day} · {d.strategyId} on {d.instrumentId}: {d.candles} candles, {d.orders} orders (
      {d.entries} entries, {d.exits} exits), {d.checks} position checks,{' '}
      {d.matched ? 'positions matched every time' : `${String(d.mismatches.length)} mismatches`} · algo ID{' '}
      {d.algoId} · at most {d.maxOrdersInASecond} orders in a second (limit {d.maxOrdersPerSec})
    </div>
  )
}

/** Broker accounts (Phase 10 plug-in point): only the in-memory sandbox can connect; LIVE stays off. */
export function BrokersPanel() {
  const tz = useUi((s) => s.tz)
  const status = useBrokerStatus()
  const accounts = useBrokerAccounts()
  const registry = useRegistry()
  const add = useAddAccount()
  const del = useDeleteAccount()
  const check = useCheckAccount()
  const testDay = useTestDay()
  const [f, setF] = useState(EMPTY)
  const [problem, setProblem] = useState<string | null>(null)
  const [strategy, setStrategy] = useState('')
  const [lastDay, setLastDay] = useState<DayReplay | null>(null)
  const s = status.data
  const known = s?.known ?? { sandbox: 'Sandbox (in memory, test only)' }
  const running = (registry.data ?? []).filter((r) => r.state === 'PAPER_TRADING')
  const pick = strategy !== '' ? strategy : (running[0]?.strategyId ?? '')

  const submit = () => {
    const body = toAccount(f)
    if (typeof body === 'string') {
      setProblem(body)
      return
    }
    setProblem(null)
    add.mutate(body, {
      onSuccess: () => {
        setF(EMPTY)
      },
    })
  }

  return (
    <Panel
      title="Broker accounts"
      subtitle={
        s
          ? `LIVE is ${s.liveTradingEnabled ? 'ON' : 'off'} · installed: ${s.installed.join(', ')} · at most ${String(s.maxOrdersPerSec)} orders per second · positions checked every ${String(s.reconcileSeconds)} s · daily reconnect ${s.reconnectAt} (${s.reconnectTz})`
          : undefined
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        <p className="muted">
          A plug-in point: this build has only the in-memory sandbox, a test broker that never leaves this
          server. Real brokers can be recorded for later but cannot connect, and LIVE stays off until you
          switch it on and install an adapter. API keys are stored encrypted and never shown again.
        </p>
        <ErrorBanner error={accounts.error ?? del.error ?? check.error ?? testDay.error} />
        {lastDay && <DayResult d={lastDay} />}
        <div className="table-wrap">
          <table className="data wrap-cells" aria-label="Broker accounts">
            <thead>
              <tr>
                <th>Account</th>
                <th>Broker</th>
                <th>Mode</th>
                <th>Static IP / algo ID</th>
                <th>Keys</th>
                <th>Last check</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(accounts.data ?? []).map((a) => (
                <tr key={a.accountId}>
                  <td>
                    {a.label}
                    <div className="muted mono">{a.accountId}</div>
                  </td>
                  <td>{a.brokerLabel}</td>
                  <td>
                    <span className={`chip ${a.mode === 'live' ? 'warn' : ''}`}>{a.mode}</span>
                  </td>
                  <td className="mono">
                    {a.staticIp ?? '–'} / {a.algoId ?? '–'}
                  </td>
                  <td>{a.hasSecrets ? 'saved' : '–'}</td>
                  <td
                    className={a.lastCheck.ok === true ? 'pos' : a.lastCheck.ok === false ? 'warn' : 'muted'}
                  >
                    {a.lastCheckAt
                      ? `${dateTime(Date.parse(a.lastCheckAt), tz)} · ${typeof a.lastCheck.detail === 'string' ? a.lastCheck.detail : ''}`
                      : 'never'}
                  </td>
                  <td>
                    <span className="row" style={{ gap: 6, flexWrap: 'nowrap', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="btn2"
                        disabled={check.isPending}
                        onClick={() => {
                          check.mutate(a.accountId)
                        }}
                      >
                        Check
                      </button>
                      {a.installed && a.mode === 'test' && (
                        <button
                          type="button"
                          className="btn2"
                          disabled={testDay.isPending || !pick}
                          onClick={() => {
                            testDay.mutate(
                              { id: a.accountId, strategyId: pick },
                              {
                                onSuccess: (d) => {
                                  setLastDay(d)
                                },
                              },
                            )
                          }}
                        >
                          {testDay.isPending ? 'Replaying…' : 'Run a test day'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-danger"
                        disabled={del.isPending}
                        onClick={() => {
                          del.mutate(a.accountId)
                        }}
                      >
                        Remove
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
              {accounts.data?.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted">
                    No broker accounts yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {running.length > 0 && (
          <div className="field">
            <label className="lbl" htmlFor="ba-strategy">
              Strategy for a test day (its last full day of candles, positions checked after every candle)
            </label>
            <select
              id="ba-strategy"
              className="input"
              value={pick}
              onChange={(e) => {
                setStrategy(e.target.value)
              }}
            >
              {running.map((r) => (
                <option key={r.strategyId} value={r.strategyId}>
                  {r.name} ({r.strategyId})
                </option>
              ))}
            </select>
          </div>
        )}
        <span className="nav-title">Add an account</span>
        <div className="lc-grid">
          <div className="field">
            <label className="lbl" htmlFor="ba-label">
              Name
            </label>
            <input
              id="ba-label"
              className="input"
              value={f.label}
              onChange={(e) => {
                setF({ ...f, label: e.target.value })
              }}
            />
          </div>
          <div className="field">
            <label className="lbl" htmlFor="ba-broker">
              Broker
            </label>
            <select
              id="ba-broker"
              className="input"
              value={f.broker}
              onChange={(e) => {
                setF({ ...f, broker: e.target.value, mode: e.target.value === 'sandbox' ? 'test' : f.mode })
              }}
            >
              {Object.entries(known).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="lbl" htmlFor="ba-mode">
              Mode
            </label>
            <select
              id="ba-mode"
              className="input"
              value={f.mode}
              disabled={f.broker === 'sandbox'}
              onChange={(e) => {
                setF({ ...f, mode: e.target.value as 'test' | 'live' })
              }}
            >
              <option value="test">Test environment</option>
              <option value="live">Live (real money)</option>
            </select>
          </div>
          <div className="field">
            <label className="lbl" htmlFor="ba-ip">
              Static IP (set at the broker)
            </label>
            <input
              id="ba-ip"
              className="input"
              value={f.staticIp}
              onChange={(e) => {
                setF({ ...f, staticIp: e.target.value })
              }}
            />
          </div>
          <div className="field">
            <label className="lbl" htmlFor="ba-algo">
              Algo ID
            </label>
            <input
              id="ba-algo"
              className="input"
              value={f.algoId}
              onChange={(e) => {
                setF({ ...f, algoId: e.target.value })
              }}
            />
          </div>
          <div className="field">
            <label className="lbl" htmlFor="ba-key">
              API key
            </label>
            <input
              id="ba-key"
              className="input"
              type="password"
              autoComplete="off"
              value={f.apiKey}
              onChange={(e) => {
                setF({ ...f, apiKey: e.target.value })
              }}
            />
          </div>
          <div className="field">
            <label className="lbl" htmlFor="ba-secret">
              API secret
            </label>
            <input
              id="ba-secret"
              className="input"
              type="password"
              autoComplete="off"
              value={f.apiSecret}
              onChange={(e) => {
                setF({ ...f, apiSecret: e.target.value })
              }}
            />
          </div>
        </div>
        {problem && (
          <div className="error" role="alert">
            {problem}
          </div>
        )}
        <ErrorBanner error={add.error} />
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn2" disabled={add.isPending} onClick={submit}>
            Add account
          </button>
        </div>
      </div>
    </Panel>
  )
}
