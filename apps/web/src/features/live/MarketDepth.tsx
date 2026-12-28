import type { CSSProperties } from 'react'

import type { LiveDepth, LiveInstrument } from '@desk/live-stream'
import { Panel } from '@desk/ui-kit'
import { price, qty, unitName } from './tradeNumbers'

type Level = LiveDepth['bids'][number]

/** The page shows this many at most; a market with few orders can have less. */
const MOST_LEVELS = 5

/** The cells of one side, the price next to the middle. The bar behind them: longer is more. */
function SideCells({
  side,
  level,
  most,
  decimals,
}: {
  side: 'bid' | 'ask'
  level: Level | undefined
  most: number
  decimals: number
}) {
  const share = { '--share': `${String(level ? (level.qty / most) * 100 : 0)}%` } as CSSProperties
  const cells = [
    <span key="quantity" className="number">
      {level?.qty.toLocaleString('en-IN') ?? '–'}
    </span>,
    <b key="price" className={`number ${side === 'bid' ? 'positive' : 'negative'}`}>
      {level ? price(level.price, decimals) : '–'}
    </b>,
  ]
  return (
    <td className={`depth-${side}`} style={share}>
      <div>{side === 'bid' ? cells : cells.reverse()}</div>
    </td>
  )
}

const sum = (levels: Level[]) => levels.reduce((amount, level) => amount + level.qty, 0)

/** The best bids and asks, best price first. Every change is on the screen at once. */
export function MarketDepth({
  instrument,
  depth,
}: {
  instrument: LiveInstrument
  depth: LiveDepth | undefined
}) {
  const bids = depth?.bids.slice(0, MOST_LEVELS) ?? []
  const asks = depth?.asks.slice(0, MOST_LEVELS) ?? []
  const levels = Math.max(bids.length, asks.length)
  const most = Math.max(1, ...bids.map((level) => level.qty), ...asks.map((level) => level.qty))
  const unit = unitName(instrument)
  return (
    <Panel label="Bids and asks" className="market-depth">
      {levels > 0 ? (
        <>
          <table>
            <thead>
              <tr>
                <th scope="col">
                  <div>
                    <span>{unit}</span>
                    <span>Bid</span>
                  </div>
                </th>
                <th scope="col">
                  <div>
                    <span>Ask</span>
                    <span>{unit}</span>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: levels }, (_, row) => (
                <tr key={row}>
                  <SideCells side="bid" level={bids[row]} most={most} decimals={instrument.priceDecimals} />
                  <SideCells side="ask" level={asks[row]} most={most} decimals={instrument.priceDecimals} />
                </tr>
              ))}
            </tbody>
          </table>
          <div className="depth-totals">
            <span className="positive">{qty(instrument, sum(bids))} to buy</span>
            <span className="negative">{qty(instrument, sum(asks))} to sell</span>
          </div>
        </>
      ) : (
        <p className="muted">No bids and asks yet. They show up here while {instrument.exchange} is open.</p>
      )}
    </Panel>
  )
}
