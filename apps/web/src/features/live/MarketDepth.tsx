import type { CSSProperties } from 'react'

import type { LiveDepth, LiveInstrument } from '@desk/live-stream'
import { price, tickTime } from './tradeNumbers'

type Level = LiveDepth['bids'][number]

/** The page shows this many at most. How many there are is up to the broker (5 for MCX). */
const MOST_LEVELS = 8
/** After this long without a change the panel says when the last one came. */
const QUIET_MS = 10_000

const amount = (value: number | null | undefined) => value?.toLocaleString('en-IN') ?? '–'

/** The cells of one side, the price next to the middle. The bar behind the quantity: longer is more. */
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
  const share = { '--share': `${level ? (level.qty / most) * 100 : 0}%` } as CSSProperties
  const cells = [
    <td key="orders" className="number dimmed">
      {amount(level?.orders)}
    </td>,
    <td key="quantity" className="number depth-quantity" style={share}>
      {amount(level?.qty)}
    </td>,
    <td key="price" className={`number ${side === 'bid' ? 'positive' : 'negative'}`}>
      {level ? price(level.price, decimals) : '–'}
    </td>,
  ]
  return side === 'bid' ? cells : cells.reverse()
}

/** The best bids and asks, best price first. Every change is on the screen at once. */
export function MarketDepth({
  instrument,
  depth,
  timeZone,
  now,
  noDepth,
}: {
  instrument: LiveInstrument
  depth: LiveDepth | undefined
  timeZone: string
  now: number
  /** An index: nobody can buy or sell it, so it has no bids and asks. */
  noDepth: boolean
}) {
  const bids = depth?.bids.slice(0, MOST_LEVELS) ?? []
  const asks = depth?.asks.slice(0, MOST_LEVELS) ?? []
  const levels = Math.max(bids.length, asks.length)
  const most = Math.max(1, ...bids.map((level) => level.qty), ...asks.map((level) => level.qty))
  return (
    <section className="market-depth" aria-label="Bids and asks">
      {depth && levels > 0 ? (
        <table>
          <caption>
            Best {levels} bids and asks
            {now - depth.at > QUIET_MS && (
              <span className="dimmed">
                {' '}
                · last change {tickTime(depth.at, timeZone, new Date(now)).slice(0, -4)}
              </span>
            )}
          </caption>
          <thead>
            <tr>
              <th scope="col">Orders</th>
              <th scope="col">Quantity</th>
              <th scope="col">Bid</th>
              <th scope="col">Ask</th>
              <th scope="col">Quantity</th>
              <th scope="col">Orders</th>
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
      ) : (
        <p>
          {noDepth
            ? 'An index has no bids and asks.'
            : `No bids and asks yet. They show up here while ${instrument.exchange} is open.`}
        </p>
      )}
    </section>
  )
}
