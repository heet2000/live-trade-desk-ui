import { memo, useState } from 'react'

import type { LiveDepth, LiveInstrument, LiveTicks } from '@desk/live-stream'
import { Icon, StatusDot } from '@desk/ui-kit'
import { MarketDepth } from './MarketDepth'
import { price, qty, signed, tickTime } from './tradeNumbers'
import { Fact } from './liveParts'

/** The live price in the header. It flashes green or red each time it moves. */
export function PriceFact({ instrument }: { instrument: LiveInstrument }) {
  const [seen, setSeen] = useState({ last: instrument.last, flash: '', flashes: 0 })
  if (seen.last !== instrument.last) {
    const nextFlash = seen.flashes + 1 // even, odd, even, ...: another class name replays the animation
    setSeen({
      last: instrument.last,
      flash: `${instrument.last > seen.last ? 'rise' : 'fall'}-${nextFlash % 2 ? 'odd' : 'even'}`,
      flashes: nextFlash,
    })
  }
  return (
    <Fact
      label={instrument.description}
      value={price(instrument.last, instrument.priceDecimals)}
      className={`live-price ${seen.flash}`}
      extra={
        <i className={`number ${instrument.changeToday < 0 ? 'negative' : 'positive'}`}>
          {signed(instrument.changeToday, instrument.priceDecimals)} today
        </i>
      }
    />
  )
}

/** One trade of the list. Drawn once: a new tick adds its own row and leaves the others alone. */
const TapeRow = memo(function TapeRow({
  time,
  last,
  move,
  decimals,
  amount,
}: {
  time: string
  last: number
  /** Against the trade before it. */
  move: number
  decimals: number
  amount: string
}) {
  return (
    <li>
      <span className="number dimmed">{time}</span>
      <span className="number align-end">{price(last, decimals)}</span>
      <span className={`number price-move ${move > 0 ? 'positive' : move < 0 ? 'negative' : 'dimmed'}`}>
        {move ? <Icon name={move > 0 ? 'arrowUp' : 'arrowDown'} size={12} /> : null}
        {move ? signed(move, decimals) : '0'}
      </span>
      <span className="number align-end dimmed">{amount}</span>
    </li>
  )
})

/** After this long without an update the list says when the last one came. */
const QUIET_MS = 10_000

/** Every trade of the exchange as it comes, newest first, and the best bids and asks beside them. */
export function LiveTape({
  instrument,
  ticks,
  depth,
  timeZone,
  now,
}: {
  instrument: LiveInstrument
  ticks: LiveTicks | undefined
  depth: LiveDepth | undefined
  timeZone: string
  now: number
}) {
  const last = ticks?.last
  const shownPrice = (value: number | null | undefined) =>
    value ? price(value, instrument.priceDecimals) : '–'
  // the broker sends its last value again after the close: it arrives now, but it is an old price
  const closed = last?.marketOpen === false
  const live = !!last && !closed && now - last.at < QUIET_MS
  const rows = ticks?.trades ?? []
  const today = new Date(now)
  return (
    <section className="live-tape" aria-label="Live ticks">
      <div className="tape-head">
        <h2>Live ticks</h2>
        {last && (
          <span className="live-status">
            <StatusDot tone={live ? 'positive' : 'muted'} />
            {live
              ? 'Live'
              : closed
                ? `Market closed, last price ${tickTime(last.time * 1000, timeZone, today).slice(0, -4)}`
                : `Last tick ${tickTime(last.at, timeZone, today).slice(0, -4)}`}
          </span>
        )}
        <span className="grow" />
        {last && (
          <span className="bid-ask">
            {(last.bid ?? last.ask) !== null && (
              <>
                Bid <b className="number">{shownPrice(last.bid)}</b> Ask{' '}
                <b className="number">{shownPrice(last.ask)}</b>
              </>
            )}
            {last.volume !== null && (
              <span className="phone-hidden">
                Traded today <b className="number">{qty(instrument, last.volume)}</b>
              </span>
            )}
          </span>
        )}
      </div>
      <div className="tape-body">
        {rows.length ? (
          <ol tabIndex={0} aria-label="Trades on the exchange, newest first">
            {rows
              .map((tick, index) => {
                const before = rows[index - 1]
                const move = before ? tick.price - before.price : 0
                return (
                  <TapeRow
                    key={tick.id}
                    time={tickTime(tick.at, timeZone, today)}
                    last={tick.price}
                    move={move}
                    decimals={instrument.priceDecimals}
                    amount={tick.qty ? qty(instrument, tick.qty) : ''}
                  />
                )
              })
              .reverse()}
          </ol>
        ) : (
          <p>
            No ticks yet. They show up here as they happen while {instrument.exchange} is open and you are
            logged in to your broker.
          </p>
        )}
        <MarketDepth
          instrument={instrument}
          depth={depth}
          timeZone={timeZone}
          now={now}
          noDepth={last?.volume === null}
        />
      </div>
    </section>
  )
}
