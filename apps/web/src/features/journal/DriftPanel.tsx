import { Link } from 'react-router'

import { ErrorBanner, Panel } from '@desk/ui-kit'
import { dateTime, num } from '@desk/ui-kit/format'
import { useUi } from '../../lib/ui'
import { openDrift, useDrift, useDriftAlerts, type DriftReport } from './journal'

const STATUS: Record<DriftReport['status'], string> = {
  ok: 'within limits',
  drift: 'drifting',
  waiting: 'waiting for trades',
  none: 'nothing to compare',
}

/** Paper vs the approved backtest for one strategy (Phase 9). */
export function DriftPanel({ strategyId }: { strategyId: string }) {
  const drift = useDrift(strategyId)
  const d = drift.data
  return (
    <Panel
      title="Drift vs backtest"
      subtitle={`${strategyId}: paper trades of the current version against its approved backtest`}
      actions={
        d && (
          <span className={`chip ${d.status === 'drift' ? 'warn' : d.status === 'ok' ? 'pos' : ''}`}>
            {STATUS[d.status]}
          </span>
        )
      }
    >
      <ErrorBanner error={drift.error} />
      {d && (
        <div className="stack" style={{ gap: 8 }}>
          {d.note && <span className="muted">{d.note}</span>}
          {d.metrics.length > 0 && (
            <div className="table-wrap">
              <table className="data" aria-label="Drift">
                <thead>
                  <tr>
                    <th>Measure</th>
                    <th className="right">Paper</th>
                    <th className="right">Backtest</th>
                    <th>Limit</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {d.metrics.map((m) => (
                    <tr key={m.key}>
                      <td>{m.label}</td>
                      <td className="right num">{num(m.paper, 2)}</td>
                      <td className="right num">{num(m.backtest, 2)}</td>
                      <td className="muted">{m.limit}</td>
                      <td className={m.status === 'drift' ? 'warn' : m.status === 'ok' ? 'pos' : 'muted'}>
                        {m.status === 'waiting' ? 'waiting' : m.status === 'ok' ? 'ok' : 'drift'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <span className="muted">
            {d.paperTrades} paper trades over {d.paperDays} trading days ·{' '}
            <Link to={`/strategies/${encodeURIComponent(strategyId)}/lifecycle`}>lifecycle and gates</Link>
          </span>
        </div>
      )}
    </Panel>
  )
}

/** Strategies drifting from their backtest right now (all strategies). */
export function DriftAlerts() {
  const tz = useUi((s) => s.tz)
  const alerts = useDriftAlerts()
  const open = openDrift(alerts.data ?? [])
  if (!open.length) return null
  return (
    <div className="drift-alert" role="status" aria-label="Drift alert">
      <strong>Drift alert</strong>
      <ul className="stack" style={{ gap: 4, margin: '6px 0 0', paddingLeft: 18 }}>
        {open.map((a) => (
          <li key={a.alertId}>
            {a.message} · {dateTime(Date.parse(a.createdAt), tz)} ·{' '}
            <Link to={`/strategies/${encodeURIComponent(a.strategyId)}/lifecycle`}>review</Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
