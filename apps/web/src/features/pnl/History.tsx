import { useState } from 'react'

import { EXIT_WORD, inr, price, tone, trades, when } from '../../shared/trading'
import { dayName, type PnlTrade } from './pnl'

const PAGE = 50

/** Every closed trade, newest first, or those of one day. */
export function History({
  rows,
  day,
  timeZone,
  onAll,
}: {
  rows: PnlTrade[]
  day: string | null
  timeZone: string
  onAll: () => void
}) {
  const [shown, setShown] = useState(PAGE)
  const list = day ? rows.filter((trade) => trade.day === day) : rows
  return (
    <section className="panel" aria-label="Trade history">
      <div className="panel-head">
        <div className="stack" style={{ gap: 2 }}>
          <h2 className="section-title">Trade history</h2>
          <span className="muted">
            {day
              ? `${trades(list.length)} closed on ${dayName(day)}`
              : `${trades(list.length)}, newest first`}
          </span>
        </div>
        {day && (
          <button type="button" className="button-secondary" onClick={onAll}>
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
              {list.slice(0, shown).map((trade) => (
                <tr key={trade.tradeKey}>
                  <td className="numeric">{when(trade.closedAt, timeZone)}</td>
                  <td>
                    {trade.side === 'buy' ? 'Buy' : 'Sell'} {trade.qty} {trade.unit}, {trade.instrument}
                  </td>
                  <td>{trade.strategyName}</td>
                  <td className="numeric">{when(trade.openedAt, timeZone)}</td>
                  <td className="numeric right">{price(trade.entry, 2)}</td>
                  <td className="numeric right">{price(trade.exit, 2)}</td>
                  <td>{EXIT_WORD[trade.reason] ?? 'Closed'}</td>
                  <td className="numeric right">{inr(trade.costs, false)}</td>
                  <td className={`numeric right ${tone(trade.pnl)}`}>{inr(trade.pnl)}</td>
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
          className="button-secondary"
          style={{ alignSelf: 'center' }}
          onClick={() => {
            setShown((count) => count + PAGE)
          }}
        >
          Show {Math.min(PAGE, list.length - shown)} more
        </button>
      )}
    </section>
  )
}
