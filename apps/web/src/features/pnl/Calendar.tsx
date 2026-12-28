import { useMemo, type CSSProperties } from 'react'

import { IconButton } from '@desk/ui-kit'
import { dayName, monthName } from '../../shared/days'
import type { PnlDay, StrategyPnl } from '../../shared/strategyPnl'
import { inr, tone, trades } from '../../shared/trading'
import { addMonths, isWeekend, shortAmount, strength, weeks } from './pnlCalendar'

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

/** One month, day by day: green for profit, red for loss, the stronger the bigger. */
export function Calendar({ data, today, month, onMonth, day, onDay }: Props) {
  const byDay = useMemo(() => new Map(data.days.map((result) => [result.day, result])), [data.days])
  const sum = data.months.find((monthTotal) => monthTotal.month === month)
  const results = data.days.filter((result) => result.day.startsWith(month))
  const biggest = Math.max(0, ...results.map((result) => Math.abs(result.pnl)))
  const weekend = results.some((result) => isWeekend(result.day))
  const thisMonth = today.slice(0, 7)
  const first = data.months[0]?.month ?? thisMonth

  return (
    <section className="panel pnl-month" aria-label="Profit and loss by day">
      <div className="month-head">
        <IconButton
          label="Month before"
          icon="left"
          disabled={month <= first}
          onClick={() => {
            onMonth(addMonths(month, -1))
          }}
        />
        <h2 className="section-title" aria-live="polite">
          {monthName(month)}
        </h2>
        <IconButton
          label="Month after"
          icon="right"
          disabled={month >= thisMonth}
          onClick={() => {
            onMonth(addMonths(month, 1))
          }}
        />
      </div>
      <table className="pnl-calendar">
        <thead>
          <tr>
            {WEEKDAYS.slice(0, weekend ? 7 : 5).map((weekday) => (
              <th key={weekday} scope="col">
                {weekday}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks(month, weekend).map((week, weekIndex) => (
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
      <p className="muted month-foot">
        <span>
          <b className={`number ${tone(sum?.pnl ?? 0)}`}>{inr(sum?.pnl ?? 0)}</b>, {trades(sum?.trades ?? 0)}
        </span>
        <span>Stronger colour, bigger day</span>
      </p>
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
      style={{ '--strength': `${String(strength(result.pnl, biggest))}%` } as CSSProperties}
      aria-pressed={picked}
      aria-label={`${dayName(date)}: ${word(result.pnl)} ${inr(result.pnl)}, ${trades(result.trades)}`}
      onClick={onPick}
    >
      <span>{dayOfMonth}</span>
      <b className="number">{shortAmount(result.pnl)}</b>
    </button>
  )
}
