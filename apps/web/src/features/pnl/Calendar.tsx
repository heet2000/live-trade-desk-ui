import { useMemo } from 'react'

import { Ico } from '@desk/ui-kit'
import { inr, tone, trades } from '../../shared/trading'
import { addMonths, dayName, inrShort, level, monthName, weeks, type PnlDay, type StrategyPnl } from './pnl'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const word = (pnl: number) => ({ pos: 'profit', neg: 'loss', '': 'no profit or loss' })[tone(pnl)]

interface Props {
  data: StrategyPnl
  /** Today in India, "2026-12-28". */
  today: string
  month: string
  onMonth: (month: string) => void
  /** The day whose trades the list below shows. */
  day: string | null
  onDay: (day: string | null) => void
}

/** One month, day by day: green for profit, red for loss, the darker the bigger. */
export function Calendar({ data, today, month, onMonth, day, onDay }: Props) {
  const byDay = useMemo(() => new Map(data.days.map((d) => [d.day, d])), [data.days])
  const sum = data.months.find((m) => m.month === month)
  const biggest = Math.max(0, ...data.days.filter((d) => d.day.startsWith(month)).map((d) => Math.abs(d.pnl)))
  const thisMonth = today.slice(0, 7)
  const first = data.months[0]?.month ?? thisMonth

  return (
    <section className="panel" aria-label="Profit and loss by day">
      <div className="panel-head">
        <div className="pl-month">
          <button
            type="button"
            className="btn2"
            aria-label="Month before"
            disabled={month <= first}
            onClick={() => {
              onMonth(addMonths(month, -1))
            }}
          >
            <Ico name="left" />
          </button>
          <h2 className="h2" aria-live="polite">
            {monthName(month)}
          </h2>
          <button
            type="button"
            className="btn2"
            aria-label="Month after"
            disabled={month >= thisMonth}
            onClick={() => {
              onMonth(addMonths(month, 1))
            }}
          >
            <Ico name="right" />
          </button>
        </div>
        <span className="pl-sum">
          <b className={`num ${tone(sum?.pnl ?? 0)}`}>{inr(sum?.pnl ?? 0)}</b>
          <span className="muted">{trades(sum?.trades ?? 0)} this month</span>
        </span>
      </div>
      <table className="pl-cal">
        <thead>
          <tr>
            {WEEKDAYS.map((w) => (
              <th key={w} scope="col">
                {w}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks(month).map((w, n) => (
            <tr key={n}>
              {w.map((d, i) => (
                <td key={d ?? `x${String(i)}`} data-today={d === today || undefined}>
                  {d && (
                    <Day
                      date={d}
                      result={byDay.get(d)}
                      biggest={biggest}
                      picked={d === day}
                      onPick={() => {
                        onDay(d === day ? null : d)
                      }}
                    />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pl-legend muted">
        <span>
          Big loss{' '}
          {[4, 3, 2, 1].map((l) => (
            <i key={l} data-tone="neg" data-level={l} />
          ))}{' '}
          small loss
        </span>
        <span>
          Small profit{' '}
          {[1, 2, 3, 4].map((l) => (
            <i key={l} data-tone="pos" data-level={l} />
          ))}{' '}
          big profit
        </span>
        <span>Compared with the biggest day of the month. Days are MCX trading days (India).</span>
      </div>
    </section>
  )
}

function Day({
  date,
  result,
  biggest,
  picked,
  onPick,
}: {
  date: string
  result: PnlDay | undefined
  biggest: number
  picked: boolean
  onPick: () => void
}) {
  const n = Number(date.slice(8))
  if (!result) return <span className="pl-day">{n}</span>
  return (
    <button
      type="button"
      className="pl-day"
      data-tone={tone(result.pnl) || undefined}
      data-level={level(result.pnl, biggest)}
      aria-pressed={picked}
      aria-label={`${dayName(date)}: ${word(result.pnl)} ${inr(result.pnl)}, ${trades(result.trades)}`}
      onClick={onPick}
    >
      <span>{n}</span>
      <b className="num wide">{inr(result.pnl)}</b>
      <b className="num narrow">{inrShort(result.pnl)}</b>
      <small className="wide">{trades(result.trades)}</small>
    </button>
  )
}
