import { Link, useParams } from 'react-router'

import { ErrorBanner, Loading, PageHeader, Panel } from '@desk/ui-kit'
import { dateTime, num, pct, signClass } from '@desk/ui-kit/format'
import { useUi } from '../../lib/ui'
import { useLabOptions, useSavedRuns } from './lab'

/** A strategy's saved backtest runs (view only: the backend starts runs). */
export function LabRunsPage() {
  const { strategyId = '' } = useParams()
  const tz = useUi((s) => s.tz)
  const runs = useSavedRuns(strategyId)
  const options = useLabOptions(strategyId)

  return (
    <div className="stack" style={{ gap: 16 }}>
      <PageHeader
        level={2}
        title="Backtest lab"
        subtitle={
          <>
            {options.data
              ? `${options.data.name} (${strategyId}@${String(options.data.version)})`
              : strategyId}{' '}
            · runs started by the backend
          </>
        }
      />
      <ErrorBanner error={options.error} />
      <Panel title="Saved runs" subtitle="Open a run to see its report.">
        <ErrorBanner error={runs.error} />
        {runs.isPending ? (
          <Loading />
        ) : runs.data?.length ? (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Started</th>
                  <th>Status</th>
                  <th>Period</th>
                  <th className="right">Trades</th>
                  <th className="right">Net return</th>
                  <th className="right">Sharpe</th>
                  <th className="right">Max DD</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {runs.data.map((r) => (
                  <tr key={r.backtestId}>
                    <td>
                      <Link to={`/strategies/${encodeURIComponent(strategyId)}/backtests/${r.backtestId}`}>
                        {dateTime(Date.parse(r.createdAt), tz)}
                      </Link>
                    </td>
                    <td>
                      {r.status === 'running' ? `running ${pct(r.progress * 100, 0)}` : r.status}
                      {r.error && <div className="neg">{r.error}</div>}
                    </td>
                    <td className="num">
                      {r.period?.from ?? '…'} → {r.period?.to ?? '…'}
                    </td>
                    <td className="right num">{num(r.headline?.trades, 0)}</td>
                    <td className={`right num ${signClass(r.headline?.netReturnPct)}`}>
                      {pct(r.headline?.netReturnPct, 1, true)}
                    </td>
                    <td className="right num">{num(r.headline?.sharpe, 2)}</td>
                    <td className="right num neg">{pct(r.headline?.maxDrawdownPct, 1)}</td>
                    <td className="muted">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <span className="muted">No runs yet.</span>
        )}
      </Panel>
    </div>
  )
}
