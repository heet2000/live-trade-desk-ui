import { Button, DataTable, LoadError, Loading, MoreButton } from '@desk/ui-kit'
import { shortDay } from '../../shared/days'
import { EXIT_WORD, inr, price, tone, trades, when } from '../../shared/trading'
import { useScreenSize } from '../../shared/useScreenSize'
import { useClosedTrades, type ClosedTrade } from './pnlCalendar'

/** "12,480", and "12,480.50" only when it is not a whole number. */
const shownPrice = (value: number) => price(value, Number.isInteger(value) ? 0 : 2)

const Trade = ({ trade }: { trade: ClosedTrade }) => (
  <span data-side={trade.side}>
    <b className="side-word">{trade.side === 'buy' ? 'Buy' : 'Sell'}</b> <b>{trade.strategyName}</b>
  </span>
)

/** What the row has no room for: shown when the mouse rests on it. */
const details = (trade: ClosedTrade, timeZone: string) =>
  `${String(trade.qty)} ${trade.unit}, ${trade.instrument}. Opened ${when(trade.openedAt, timeZone)}, closed ${when(trade.closedAt, timeZone)}. ${EXIT_WORD[trade.reason] ?? 'Closed'}. Costs ${inr(trade.costs, false)}.`

/** Every closed trade, newest first, or those of one day. */
export function TradeHistory({
  strategyId,
  count,
  day,
  timeZone,
  onAll,
}: {
  strategyId: string
  /** How many there are, also those that are not loaded yet. */
  count: number
  day: string | null
  timeZone: string
  onAll: () => void
}) {
  const phone = useScreenSize() === 'phone'
  const history = useClosedTrades(strategyId, day)
  const list = history.data?.pages.flatMap((page) => page.trades)
  return (
    <section className="panel trade-history-panel" aria-label="Trade history">
      <div className="panel-head">
        <h2 className="section-title">Trade history</h2>
        {day ? (
          <span className="row">
            <span className="muted">
              {trades(count)} closed on {shortDay(day)}
            </span>
            <Button kind="quiet" onClick={onAll}>
              Show all days
            </Button>
          </span>
        ) : (
          <span className="muted">Newest first</span>
        )}
      </div>
      {history.error && <LoadError error={history.error} missing="The list of trades needs" />}
      {history.isPending && <Loading />}
      {list && list.length > 0 && phone && (
        <ul className="trade-rows">
          {list.map((trade) => (
            <li key={trade.tradeKey} title={details(trade, timeZone)}>
              <div>
                <Trade trade={trade} /> <span className="muted">{shortDay(trade.day)}</span>
                <span className="number dimmed">
                  {shownPrice(trade.entry)} → {shownPrice(trade.exit)}
                </span>
              </div>
              <b className={`number ${tone(trade.pnl)}`}>{inr(trade.pnl)}</b>
            </li>
          ))}
        </ul>
      )}
      {list && list.length > 0 && !phone && (
        <DataTable label="Closed trades">
          <thead>
            <tr>
              <th scope="col">Closed</th>
              <th scope="col">Trade</th>
              <th scope="col" className="right">
                Entry
              </th>
              <th scope="col" className="right">
                Exit
              </th>
              <th scope="col" className="right">
                P&L after costs
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((trade) => (
              <tr key={trade.tradeKey} title={details(trade, timeZone)}>
                <td className="number dimmed">{shortDay(trade.day)}</td>
                <td>
                  <Trade trade={trade} />
                </td>
                <td className="number right">{shownPrice(trade.entry)}</td>
                <td className="number right">{shownPrice(trade.exit)}</td>
                <td className={`number right ${tone(trade.pnl)}`}>{inr(trade.pnl)}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      {list?.length === 0 && (
        <p className="muted">No closed trades yet. Each one shows here when it closes.</p>
      )}
      <MoreButton query={history} />
    </section>
  )
}
