import { useState } from 'react'

import { EXIT_WORD, inr, price, tone, trades, when } from '../../shared/trading'
import { dayName, type PnlTrade } from './pnl'

const PAGE = 50

/** Every closed trade, newest first, or those of one day. */
export function History({
  rows,
  day,
  tz,
  onAll,
}: {
  rows: PnlTrade[]
  day: string | null
  tz: string
  onAll: () => void
}) {
  const [shown, setShown] = useState(PAGE)
  const list = day ? rows.filter((t) => t.day === day) : rows
  return (
    <section className="panel" aria-label="Trade history">
      <div className="panel-head">
        <div className="stack" style={{ gap: 2 }}>
          <h2 className="h2">Trade history</h2>
          <span className="muted">
            {day
              ? `${trades(list.length)} closed on ${dayName(day)}`
              : `${trades(list.length)}, newest first`}
          </span>
        </div>
        {day && (
          <button type="button" className="btn2" onClick={onAll}>
            Show all days
          </button>
        )}
      </div>
      {list.length ? (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Closed</th>
                <th scope="col">Trade</th>
                <th scope="col">Rule</th>
                <th scope="col">Opened</th>
                <th scope="col" className="right">
                  Entry
                </th>
                <th scope="col" className="right">
                  Exit
                </th>
                <th scope="col">Why it closed</th>
                <th scope="col" className="right">
                  Costs
                </th>
                <th scope="col" className="right">
                  P&L
                </th>
              </tr>
            </thead>
            <tbody>
              {list.slice(0, shown).map((t) => (
                <tr key={t.tradeKey}>
                  <td className="num">{when(t.closedAt, tz)}</td>
                  <td>
                    {t.side === 'buy' ? 'Buy' : 'Sell'} {t.qty} {t.unit}, {t.instrument}
                  </td>
                  <td>{t.strategyName}</td>
                  <td className="num">{when(t.openedAt, tz)}</td>
                  <td className="num right">{price(t.entry, 2)}</td>
                  <td className="num right">{price(t.exit, 2)}</td>
                  <td>{EXIT_WORD[t.reason] ?? 'Closed'}</td>
                  <td className="num right">{inr(t.costs, false)}</td>
                  <td className={`num right ${tone(t.pnl)}`}>{inr(t.pnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted" style={{ margin: 0 }}>
          No closed trades yet. Each one shows here when it closes.
        </p>
      )}
      {list.length > shown && (
        <button
          type="button"
          className="btn2"
          style={{ alignSelf: 'center' }}
          onClick={() => {
            setShown((n) => n + PAGE)
          }}
        >
          Show {Math.min(PAGE, list.length - shown)} more
        </button>
      )}
    </section>
  )
}
