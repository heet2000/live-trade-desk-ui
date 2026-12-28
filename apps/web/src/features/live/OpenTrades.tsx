import type { LiveInstrument, LiveTrade } from '@desk/live-stream'
import { DataTable, Meter } from '@desk/ui-kit'
import { useScreenSize } from '../../shared/useScreenSize'
import { inr, pnl, price, qty, riskMultiple, signed, tone, tradeName, unitName } from './tradeNumbers'

interface Props {
  instrument: LiveInstrument
  stale: boolean
  chosen: string | null
  /** Trades the user asked to close that are still open. */
  closing: Set<string>
  onChoose: (tradeKey: string) => void
}

const isClosing = (trade: LiveTrade, closing: Set<string>) =>
  trade.status === 'closing' || closing.has(trade.tradeKey)

function TradeName({ trade, closing }: { trade: LiveTrade; closing: Set<string> }) {
  const state = isClosing(trade, closing)
    ? 'Closing…'
    : trade.status === 'close_failed'
      ? (trade.statusMessage ?? 'Still open, close failed')
      : null
  return (
    <>
      <span data-side={trade.side}>
        <b className="side-word">{trade.side === 'buy' ? 'Buy' : 'Sell'}</b> <b>{trade.strategyName}</b>
      </span>
      {state && <small className={trade.status === 'close_failed' ? 'negative' : 'dimmed'}> {state}</small>}
    </>
  )
}

/** How far the price is from the stop. Full at twice the first risk; amber when it is nearer than the first stop was. */
function ToStop({ instrument, trade }: { instrument: LiveInstrument; trade: LiveTrade }) {
  const points = (instrument.last - trade.stop) * (trade.side === 'buy' ? 1 : -1)
  const share = trade.initialRisk > 0 ? points / (2 * trade.initialRisk) : 1
  return (
    <Meter share={share} tone={points < trade.initialRisk ? 'warn' : undefined}>
      <span className="number">{price(Math.max(0, points), instrument.priceDecimals)}</span>
    </Meter>
  )
}

const result = (instrument: LiveInstrument, trade: LiveTrade) =>
  `${signed(riskMultiple(instrument, trade), 2)}R`

const target = (instrument: LiveInstrument, trade: LiveTrade) =>
  trade.target !== null
    ? price(trade.target, instrument.priceDecimals)
    : trade.trails === false
      ? 'None'
      : 'Trails'

/** Every open trade of one instrument. A click on one opens its details, where it can be changed and closed. */
export function OpenTrades(props: Props) {
  const { instrument, stale, chosen, closing, onChoose } = props
  const phone = useScreenSize() === 'phone'
  const shown = (value: number) => price(value, instrument.priceDecimals)
  const open = (trade: LiveTrade) => ({
    'data-trade': trade.tradeKey,
    'aria-label': `${tradeName(instrument, trade)}, ${inr(pnl(instrument, trade))}`,
    'aria-pressed': chosen === trade.tradeKey,
    onClick: () => {
      onChoose(trade.tradeKey)
    },
  })
  const profit = (trade: LiveTrade) => {
    const value = pnl(instrument, trade)
    return <span className={`number ${stale ? 'dimmed' : tone(value)}`}>{inr(value)}</span>
  }
  const title = (
    <div className="open-trades-title">
      <h2 className="section-title">Open trades</h2>
      <span className="muted">{phone ? instrument.name : instrument.description}</span>
    </div>
  )
  if (phone)
    return (
      <section className="open-trades" aria-label={`Open trades, ${instrument.name}`}>
        {title}
        {instrument.trades.map((trade) => (
          <button type="button" key={trade.tradeKey} className="panel trade-card" {...open(trade)}>
            <span className="trade-card-head">
              <span>
                <TradeName trade={trade} closing={closing} />{' '}
                <span className="dimmed">{qty(instrument, trade.qty)}</span>
              </span>
              {profit(trade)}
            </span>
            <span className="trade-card-facts">
              <span>
                Entry <b className="number">{shown(trade.entry)}</b>
              </span>
              <span>
                Stop loss <b className="number">{shown(trade.stop)}</b>
              </span>
              <span>
                Result <b className="number">{result(instrument, trade)}</b>
              </span>
            </span>
            <span className="trade-card-stop">
              Points to stop <ToStop instrument={instrument} trade={trade} />
            </span>
          </button>
        ))}
      </section>
    )
  return (
    <section className="panel open-trades" aria-label={`Open trades, ${instrument.name}`}>
      {title}
      <DataTable label={`Open trades, ${instrument.name}`}>
        <thead>
          <tr>
            <th scope="col">Trade</th>
            <th scope="col" className="right">
              {unitName(instrument)}
            </th>
            <th scope="col" className="right">
              Entry
            </th>
            <th scope="col" className="right">
              Stop loss
            </th>
            <th scope="col" className="right">
              Target
            </th>
            <th scope="col">Points to stop</th>
            <th scope="col" className="right">
              Result
            </th>
            <th scope="col" className="right">
              P&amp;L now
            </th>
          </tr>
        </thead>
        <tbody>
          {instrument.trades.map((trade) => (
            <tr
              key={trade.tradeKey}
              data-closing={isClosing(trade, closing) || undefined}
              data-chosen={chosen === trade.tradeKey || undefined}
            >
              <td>
                {/* its click area is the whole row */}
                <button type="button" className="row-button" {...open(trade)}>
                  <TradeName trade={trade} closing={closing} />
                </button>
              </td>
              <td className="number right">{trade.qty}</td>
              <td className="number right">{shown(trade.entry)}</td>
              <td className="number right">{shown(trade.stop)}</td>
              <td className={`number right${trade.target === null ? ' dimmed' : ''}`}>
                {target(instrument, trade)}
              </td>
              <td>
                <ToStop instrument={instrument} trade={trade} />
              </td>
              <td className="number right">{result(instrument, trade)}</td>
              <td className="right">
                <b>{profit(trade)}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </section>
  )
}
