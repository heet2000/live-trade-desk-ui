import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { ApiError } from '@desk/api-client'
import { ErrorBanner, Loading, PageHeader } from '@desk/ui-kit'
import { useUi } from '../../lib/ui'
import { useRegistry } from '../../shared/registry'
import { inr, tone } from '../../shared/trading'
import { Calendar } from './Calendar'
import { History } from './History'
import { todayInIndia, useStrategyPnl, type StrategyPnl } from './pnl'
import './pnl.css'

/** Profit and loss of one strategy's closed paper trades: a month by day, and every trade. */
export function PnlPage() {
  const registry = useRegistry()
  const [params, setParams] = useSearchParams()
  const rows = registry.data ?? []
  const picked = rows.find((strategy) => strategy.strategyId === params.get('strategy')) ?? rows[0]
  const pnl = useStrategyPnl(picked?.strategyId)
  const missing = pnl.error instanceof ApiError && [404, 501].includes(pnl.error.status)

  return (
    <div className="stack pnl">
      <PageHeader
        title="P&L"
        subtitle="Closed paper trades, after costs"
        actions={
          rows.length > 0 && (
            <label className="field pnl-pick">
              <span className="field-label">Strategy</span>
              <select
                className="input"
                value={picked?.strategyId}
                onChange={(event) => {
                  setParams({ strategy: event.target.value }, { replace: true })
                }}
              >
                {rows.map((strategy) => (
                  <option key={strategy.strategyId} value={strategy.strategyId}>
                    {strategy.name}
                  </option>
                ))}
              </select>
            </label>
          )
        }
      />
      <ErrorBanner error={registry.error} />
      {missing ? (
        <p className="notice">P&L is not available yet: the backend needs its newest version.</p>
      ) : (
        <ErrorBanner error={pnl.error} />
      )}
      {registry.isSuccess && !rows.length && <p className="muted">The backend has no strategy.</p>}
      {pnl.data ? (
        <Results key={pnl.data.strategyId} data={pnl.data} />
      ) : (
        (registry.isPending || (picked && pnl.isPending)) && <Loading height={400} />
      )}
    </div>
  )
}

/** One strategy. It is made new for another one: its month and day begin again. */
function Results({ data }: { data: StrategyPnl }) {
  const timeZone = useUi((state) => state.timeZone)
  const today = todayInIndia()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [day, setDay] = useState<string | null>(null)
  const { total } = data
  return (
    <>
      <dl className="pnl-total">
        <div>
          <dt>Total P&L</dt>
          <dd className={`numeric ${tone(total.pnl)}`}>{inr(total.pnl)}</dd>
        </div>
        <div>
          <dt>Closed trades</dt>
          <dd className="numeric">{total.trades}</dd>
        </div>
        <div>
          <dt>Won</dt>
          <dd className="numeric">{total.won}</dd>
        </div>
        <div>
          <dt>Lost</dt>
          <dd className="numeric">{total.lost}</dd>
        </div>
      </dl>
      <Calendar
        data={data}
        today={today}
        month={month}
        onMonth={(nextMonth) => {
          setMonth(nextMonth)
          setDay(null)
        }}
        day={day}
        onDay={setDay}
      />
      <History
        key={day}
        rows={data.trades}
        day={day}
        timeZone={timeZone}
        onAll={() => {
          setDay(null)
        }}
      />
    </>
  )
}
