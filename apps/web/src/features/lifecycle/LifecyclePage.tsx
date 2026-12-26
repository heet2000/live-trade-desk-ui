import { Link, useParams } from 'react-router'

import { ErrorBanner, Loading, PageHeader, Panel } from '@desk/ui-kit'
import { dateTime, money } from '@desk/ui-kit/format'
import { useUi } from '../../lib/ui'
import { STATE_COLOR, STATE_LABEL, useAudit, type LifecycleState } from '../../shared/registry'
import { STEPS, stepIndex, useGates, useStrategyAlerts, type GateReport, type GateResult } from './lifecycle'

function Chip({ state }: { state: LifecycleState }) {
  return (
    <span className="chip" style={{ color: STATE_COLOR[state] }} data-state={state}>
      {STATE_LABEL[state]}
    </span>
  )
}

/** DRAFT … LIVE with the current step marked; LIVE is shown locked while the switch is off. */
function StateLine({ r }: { r: GateReport }) {
  const at = stepIndex(r.state, r.pausedFrom)
  return (
    <ol className="lc-steps" aria-label="Lifecycle">
      {STEPS.map((s, i) => {
        const cls = i < at ? 'done' : i === at ? 'current' : 'todo'
        const locked = s === 'LIVE' && !r.liveTradingEnabled
        return (
          <li
            key={s}
            className={`lc-step ${cls}${locked ? ' locked' : ''}`}
            aria-current={i === at ? 'step' : undefined}
          >
            <span className="lc-dot" aria-hidden="true" />
            <span className="lc-name">
              {STATE_LABEL[s]}
              {locked ? ' (locked)' : ''}
            </span>
          </li>
        )
      })}
      {(r.state === 'PAUSED' || r.state === 'RETIRED') && (
        <li className="lc-badge">
          <Chip state={r.state} />
        </li>
      )}
    </ol>
  )
}

function GateRow({ g }: { g: GateResult }) {
  const tone = g.passed === true ? 'pass' : g.passed === false ? 'fail' : 'wait'
  const word = g.passed === true ? 'passed' : g.passed === false ? 'failed' : 'waiting'
  return (
    <li className={`gate ${tone}`}>
      <span className="gate-dot" role="img" aria-label={word} />
      <span className="gate-label">{g.label}</span>
      <span className="gate-actual num">{g.actual}</span>
      <span className="gate-rule muted">{g.rule}</span>
    </li>
  )
}

function Allocation({ r }: { r: GateReport }) {
  const tz = useUi((s) => s.tz)
  const a = r.approval
  if (!a) return null
  const lim = a.riskLimits as Record<string, number | undefined>
  const rows: [string, string][] = [
    ['Instrument', a.instrumentId],
    ['Capital', `${money(a.capital)} ${a.currency}`],
    ['Risk per trade', `${String(lim.maxRiskPerTradePct ?? '–')}%`],
    ['Daily loss limit', `${String(lim.dailyLossLimitPct ?? '–')}%`],
    [
      'Max open positions / trades per day',
      `${String(lim.maxOpenPositions ?? '–')} / ${String(lim.maxTradesPerDay ?? '–')}`,
    ],
    ['Auto-pause at drawdown', `${String(lim.drawdownHaltPct ?? '–')}%`],
    ['Broker account', a.brokerAccount === 'paper' ? 'Paper' : a.brokerAccount],
    ['Schedule', a.scheduleText],
    ['Approved', `${dateTime(Date.parse(a.approvedAt), tz)} by ${a.approvedBy}`],
    ['Reason', a.reason],
  ]
  return (
    <dl className="lc-alloc">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt className="muted">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function LiveGates({ r }: { r: GateReport }) {
  return (
    <Panel
      title="Gates to LIVE"
      subtitle="Informational: LIVE needs these, the broker (Phase 10) and a second approval."
    >
      <ul className="gates">
        {r.liveGates.map((g) => (
          <GateRow key={g.key} g={g} />
        ))}
      </ul>
      <Link to={`/journal?strategyId=${encodeURIComponent(r.strategyId)}`}>Drift details in the journal</Link>
    </Panel>
  )
}

function Audit({ sid }: { sid: string }) {
  const tz = useUi((s) => s.tz)
  const audit = useAudit(sid)
  return (
    <Panel title="Audit trail" subtitle="Every move and every gate-settings change, newest first.">
      <ErrorBanner error={audit.error} />
      <div className="table-wrap">
        <table className="data" aria-label="Audit trail">
          <thead>
            <tr>
              <th>When</th>
              <th>Who</th>
              <th>Change</th>
              <th>Version</th>
              <th>Reason</th>
            </tr>
          </thead>
          <tbody>
            {(audit.data ?? []).map((a) => (
              <tr key={a.id}>
                <td className="num">{dateTime(Date.parse(a.changedAt), tz)}</td>
                <td>{a.actor}</td>
                <td>
                  {a.fromState === a.toState
                    ? `${STATE_LABEL[a.toState]} (settings)`
                    : `${a.fromState ? STATE_LABEL[a.fromState] : 'new'} → ${STATE_LABEL[a.toState]}`}
                </td>
                <td className="num">{a.version === null ? '–' : `v${String(a.version)}`}</td>
                <td className="muted">{a.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

function Alerts({ sid }: { sid: string }) {
  const tz = useUi((s) => s.tz)
  const alerts = useStrategyAlerts(sid)
  if (!alerts.data?.length) return null
  return (
    <Panel title="Alerts">
      <ul className="stack" style={{ gap: 4 }}>
        {alerts.data.map((a) => (
          <li key={a.alertId} className={a.kind === 'drift' ? 'warn' : 'muted'}>
            {dateTime(Date.parse(a.createdAt), tz)} · {a.message}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

/** Lifecycle and approval: the state line, the gate values, the allocation and the audit trail. */
export function LifecyclePage() {
  const sid = useParams().strategyId ?? ''
  const gates = useGates(sid)
  if (gates.isPending) return <Loading height={400} />
  if (gates.isError) return <ErrorBanner error={gates.error} />
  const r = gates.data
  const enc = encodeURIComponent(sid)
  return (
    <div className="stack" style={{ gap: 16 }}>
      <PageHeader
        level={2}
        title={`${r.name} v${String(r.version ?? '–')}: lifecycle`}
        subtitle={
          <>
            {r.strategyId} · <Chip state={r.state} /> · changes of state are made by the backend
          </>
        }
      />
      <StateLine r={r} />
      <div className="lc-split">
        <div className="stack" style={{ gap: 16 }}>
          <Panel
            title="Gates to APPROVED"
            subtitle={
              r.backtest ? (
                <>
                  From{' '}
                  <Link to={`/strategies/${enc}/backtests/${r.backtest.backtestId}`}>
                    backtest {r.backtest.note || r.backtest.backtestId.slice(0, 8)}
                  </Link>{' '}
                  (v{r.backtest.version}, in-sample + out-of-sample, the spec&apos;s own parameters)
                </>
              ) : (
                <>No full backtest of v{String(r.version ?? '–')} yet (with an out-of-sample part).</>
              )
            }
          >
            <ul className="gates" aria-label="Gates to APPROVED">
              {r.backtestGates.map((g) => (
                <GateRow key={g.key} g={g} />
              ))}
              <GateRow
                g={{
                  key: 'manual',
                  label: 'Manual approval',
                  rule: 'given in the backend, with a reason',
                  actual: r.approval ? 'given' : r.state === 'BACKTESTED' ? 'waiting' : '—',
                  passed: r.approval ? true : null,
                  value: null,
                }}
              />
            </ul>
          </Panel>
          {(r.state === 'PAPER_TRADING' || r.state === 'PAUSED' || r.state === 'LIVE') && <LiveGates r={r} />}
        </div>
        <div className="stack" style={{ gap: 16 }}>
          {r.approval ? (
            <Panel title="Allocation">
              <Allocation r={r} />
            </Panel>
          ) : (
            <Panel title="Allocation">
              <p className="muted">Not approved yet. The backend records the approval and its allocation.</p>
            </Panel>
          )}
          <Alerts sid={sid} />
        </div>
      </div>
      <Audit sid={sid} />
    </div>
  )
}
