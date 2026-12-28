import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { isMissingApi } from '@desk/api-client'
import { ErrorBanner, Figures, Loading, Notice, PageHeader, SelectField } from '@desk/ui-kit'
import { useDisplaySettings } from '../../lib/displaySettings'
import { useRegistry } from '../../shared/registry'
import { inr, tone } from '../../shared/trading'
import { Calendar } from './Calendar'
import { History } from './History'
import { todayInIndia, useStrategyPnl, type StrategyPnl } from './pnlCalendar'
import './pnl.css'

/** Profit and loss of one strategy's closed paper trades: a month by day, and every trade. */
export function PnlPage() {
  const registry = useRegistry()
  const [params, setParams] = useSearchParams()
  const rows = registry.data ?? []
  const picked = rows.find((strategy) => strategy.strategyId === params.get('strategy')) ?? rows[0]
  const pnl = useStrategyPnl(picked?.strategyId)

  return (
    <div className="stack pnl">
      <PageHeader
        title="P&L"
        subtitle="Closed paper trades, after costs"
        actions={
          rows.length > 0 && (
            <SelectField
              label="Strategy"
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
            </SelectField>
          )
        }
      />
      <ErrorBanner error={registry.error} />
      {isMissingApi(pnl.error) ? (
        <Notice>P&L needs a newer backend. Update the backend and restart it.</Notice>
      ) : (
        <ErrorBanner error={pnl.error} />
      )}
      {registry.isSuccess && !rows.length && <p className="muted">There are no strategies yet.</p>}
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
  const timeZone = useDisplaySettings((state) => state.timeZone)
  const today = todayInIndia()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [day, setDay] = useState<string | null>(null)
  const { total } = data
  return (
    <>
      <Figures
        items={[
          { label: 'Total P&L', value: inr(total.pnl), tone: tone(total.pnl) },
          { label: 'Closed trades', value: total.trades },
          { label: 'Won', value: total.won },
          { label: 'Lost', value: total.lost },
        ]}
      />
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
        strategyId={data.strategyId}
        count={(day ? data.days.find((result) => result.day === day) : total)?.trades ?? 0}
        day={day}
        timeZone={timeZone}
        onAll={() => {
          setDay(null)
        }}
      />
    </>
  )
}
