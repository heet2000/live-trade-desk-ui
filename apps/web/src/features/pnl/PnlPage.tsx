import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { ErrorBanner, Figures, LoadError, Loading, SelectField } from '@desk/ui-kit'
import { useDisplaySettings } from '../../lib/displaySettings'
import { PageTop } from '../../shared/PageTop'
import { useRegistry } from '../../shared/registry'
import { useStrategyPnl, type StrategyPnl } from '../../shared/strategyPnl'
import { inr, tone } from '../../shared/trading'
import { Calendar } from './Calendar'
import { PnlByRule } from './PnlByRule'
import { todayInIndia } from './pnlCalendar'
import { biggestFall } from './curvePoints'
import { ReturnCurve } from './ReturnCurve'
import { TradeHistory } from './TradeHistory'
import './pnl.css'

/** Profit and loss of one strategy's closed paper trades: how it adds up, a month by day, and every trade. */
export function PnlPage() {
  const registry = useRegistry()
  const [params, setParams] = useSearchParams()
  const rows = registry.data ?? []
  const picked = rows.find((strategy) => strategy.strategyId === params.get('strategy')) ?? rows[0]
  const pnl = useStrategyPnl(picked?.strategyId)

  return (
    <>
      <PageTop
        title="P&L"
        subtitle="Closed paper trades, after costs"
        actions={
          rows.length > 1 && (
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
      {pnl.error && <LoadError error={pnl.error} missing="P&L needs" />}
      {registry.isSuccess && !rows.length && <p className="muted">There are no strategies yet.</p>}
      {pnl.data ? (
        <Results key={pnl.data.strategyId} data={pnl.data} />
      ) : (
        (registry.isPending || (picked && pnl.isPending)) && <Loading height={400} />
      )}
    </>
  )
}

/** One strategy. It is made new for another one: its month and day begin again. */
function Results({ data }: { data: StrategyPnl }) {
  const timeZone = useDisplaySettings((state) => state.timeZone)
  const today = todayInIndia()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [day, setDay] = useState<string | null>(null)
  const { total, days } = data
  const fall = biggestFall(days)
  const best = Math.max(0, ...days.map((result) => result.pnl))
  const won = days.filter((result) => Math.round(result.pnl) > 0).length
  return (
    <div className="pnl">
      <Figures
        items={[
          { label: 'Total P&L', value: inr(total.pnl), tone: tone(total.pnl) },
          { label: 'Winning days', value: `${String(won)} of ${String(days.length)}` },
          { label: 'Biggest fall', value: inr(fall), tone: tone(fall) },
          { label: 'Best day', value: inr(best), tone: tone(best) },
        ]}
      />
      <ReturnCurve days={days} today={today} />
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
      {/* an older backend does not send it */}
      {data.rules && <PnlByRule results={data.rules} month={month} />}
      <TradeHistory
        key={day}
        strategyId={data.strategyId}
        count={(day ? days.find((result) => result.day === day) : total)?.trades ?? 0}
        day={day}
        timeZone={timeZone}
        onAll={() => {
          setDay(null)
        }}
      />
    </div>
  )
}
