import { isMissingApi } from '@desk/api-client'
import { Button, DataTable, ErrorBanner, Loading, MoreButton, Notice, Stack } from '@desk/ui-kit'

import { EXIT_WORD, inr, price, tone, trades, when } from '../../shared/trading'
import { dayName, useClosedTrades } from './pnlCalendar'

/** Every closed trade, newest first, or those of one day. */
export function History({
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
  const history = useClosedTrades(strategyId, day)
  const list = history.data?.pages.flatMap((page) => page.trades)
  return (
    <section className="panel" aria-label="Trade history">
      <div className="panel-head">
        <Stack gap="tiny">
          <h2 className="section-title">Trade history</h2>
          <span className="muted">
            {day ? `${trades(count)} closed on ${dayName(day)}` : `${trades(count)}, newest first`}
          </span>
        </Stack>
        {day && <Button onClick={onAll}>Show all days</Button>}
      </div>
      {isMissingApi(history.error) ? (
        <Notice>The list of trades needs a newer backend. Update the backend and restart it.</Notice>
      ) : (
        <ErrorBanner error={history.error} />
      )}
      {history.isPending && <Loading />}
      {list && list.length > 0 && (
        <DataTable label="Closed trades">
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
            {list.map((trade) => (
              <tr key={trade.tradeKey}>
                <td className="number">{when(trade.closedAt, timeZone)}</td>
                <td>
                  {trade.side === 'buy' ? 'Buy' : 'Sell'} {trade.qty} {trade.unit}, {trade.instrument}
                </td>
                <td>{trade.strategyName}</td>
                <td className="number">{when(trade.openedAt, timeZone)}</td>
                <td className="number right">{price(trade.entry, 2)}</td>
                <td className="number right">{price(trade.exit, 2)}</td>
                <td>{EXIT_WORD[trade.reason] ?? 'Closed'}</td>
                <td className="number right">{inr(trade.costs, false)}</td>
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
