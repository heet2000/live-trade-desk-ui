import { useMemo } from 'react'

import { Ico } from '@desk/ui-kit'
import { inr, tone, trades } from '../../shared/trading'
import { addMonths, dayName, inrShort, level, monthName, weeks, type PnlDay, type StrategyPnl } from './pnl'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const word = (pnl: number) => ({ positive: 'profit', negative: 'loss', '': 'no profit or loss' })[tone(pnl)]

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
  const byDay = useMemo(() => new Map(data.days.map((day) => [day.day, day])), [data.days])
  const sum = data.months.find((monthTotal) => monthTotal.month === month)
  const biggest = Math.max(
    0,
    ...data.days.filter((day) => day.day.startsWith(month)).map((day) => Math.abs(day.pnl)),
  )
  const thisMonth = today.slice(0, 7)
  const first = data.months[0]?.month ?? thisMonth

  return (
    <section className="panel" aria-label="Profit and loss by day">
      <div className="panel-head">
        <div className="pnl-month">
          <button
            type="button"
            className="button-secondary"
            aria-label="Month before"
            disabled={month <= first}
            onClick={() => {
              onMonth(addMonths(month, -1))
            }}
          >
            <Ico name="left" />
          </button>
          <h2 className="section-title" aria-live="polite">
            {monthName(month)}
          </h2>
          <button
            type="button"
            className="button-secondary"
            aria-label="Month after"
            disabled={month >= thisMonth}
            onClick={() => {
              onMonth(addMonths(month, 1))
            }}
          >
            <Ico name="right" />
          </button>
        </div>
        <span className="pnl-month-total">
          <b className={`numeric ${tone(sum?.pnl ?? 0)}`}>{inr(sum?.pnl ?? 0)}</b>
          <span className="muted">{trades(sum?.trades ?? 0)} this month</span>
        </span>
      </div>
      <table className="pnl-calendar">
        <thead>
          <tr>
            {WEEKDAYS.map((weekday) => (
              <th key={weekday} scope="col">
                {weekday}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks(month).map((week, weekIndex) => (
            <tr key={weekIndex}>
              {week.map((date, index) => (
                <td key={date ?? `x${String(index)}`} data-today={date === today || undefined}>
                  {date && (
                    <Day
                      date={date}
                      result={byDay.get(date)}
                      biggest={biggest}
                      picked={date === day}
                      onPick={() => {
                        onDay(date === day ? null : date)
                      }}
                    />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pnl-legend muted">
        <span>
          Big loss{' '}
          {[4, 3, 2, 1].map((level) => (
            <i key={level} data-tone="negative" data-level={level} />
          ))}{' '}
          small loss
        </span>
        <span>
          Small profit{' '}
          {[1, 2, 3, 4].map((level) => (
            <i key={level} data-tone="positive" data-level={level} />
          ))}{' '}
          big profit
        </span>
        <span>
          The darker the colour, the closer to the biggest day of the month. Days are trading days in India.
        </span>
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
  const dayOfMonth = Number(date.slice(8))
  if (!result) return <span className="pnl-day">{dayOfMonth}</span>
  return (
    <button
      type="button"
      className="pnl-day"
      data-tone={tone(result.pnl) || undefined}
      data-level={level(result.pnl, biggest)}
      aria-pressed={picked}
      aria-label={`${dayName(date)}: ${word(result.pnl)} ${inr(result.pnl)}, ${trades(result.trades)}`}
      onClick={onPick}
    >
      <span>{dayOfMonth}</span>
      <b className="numeric wide">{inr(result.pnl)}</b>
      <b className="numeric narrow">{inrShort(result.pnl)}</b>
      <small className="wide">{trades(result.trades)}</small>
    </button>
  )
}
