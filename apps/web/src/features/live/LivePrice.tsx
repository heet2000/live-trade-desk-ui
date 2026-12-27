import { memo, useState } from 'react'

import type { LiveInstrument, LiveTicks } from '@desk/live-stream'
import { Ico } from '@desk/ui-kit'
import { price, qty, signed, tickTime } from './model'
import { Fact } from './parts'

/** The live price in the header. It flashes green or red each time it moves. */
export function PriceFact({ instrument }: { instrument: LiveInstrument }) {
  const [seen, setSeen] = useState({ last: instrument.last, flash: '', flashes: 0 })
  if (seen.last !== instrument.last) {
    const nextFlash = seen.flashes + 1 // up0, up1, up0, ...: another class name replays the animation
    setSeen({
      last: instrument.last,
      flash: `${instrument.last > seen.last ? 'up' : 'dn'}${String(nextFlash % 2)}`,
      flashes: nextFlash,
    })
  }
  return (
    <Fact
      label={instrument.description}
      value={price(instrument.last, instrument.priceDecimals)}
      className={`lv-px ${seen.flash}`}
      extra={
        <i className={`m ${instrument.changeToday < 0 ? 'neg' : 'pos'}`}>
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
      <span className="m mut">{time}</span>
      <span className="m e">{price(last, decimals)}</span>
      <span className={`m mv ${move > 0 ? 'pos' : move < 0 ? 'neg' : 'mut'}`}>
        {move ? <Ico name={move > 0 ? 'arrowUp' : 'arrowDown'} size={12} /> : null}
        {move ? signed(move, decimals) : '0'}
      </span>
      <span className="m e mut">{amount}</span>
    </li>
  )
})

/** After this long without an update the list says when the last one came. */
const QUIET_MS = 10_000

/** Every trade of the exchange as it comes, newest first, with the bid and the ask. */
export function LiveTape({
  instrument,
  ticks,
  timeZone,
  now,
}: {
  instrument: LiveInstrument
  ticks: LiveTicks | undefined
  timeZone: string
  now: number
}) {
  const last = ticks?.last
  const shownPrice = (value: number | null | undefined) =>
    value ? price(value, instrument.priceDecimals) : '–'
  const live = !!last && now - last.at < QUIET_MS
  const rows = ticks?.trades ?? []
  const today = new Date(now)
  return (
    <section className="lv-tape" aria-label="Live ticks">
      <div className="hd">
        <h2>Live ticks</h2>
        {last && (
          <span className="lv-now">
            <i className={live ? 'on' : ''} />
            {live ? 'Live' : `Last tick ${tickTime(last.at, timeZone, today).slice(0, -4)}`}
          </span>
        )}
        <span className="grow" />
        {last && (
          <span className="ba">
            {(last.bid ?? last.ask) !== null && (
              <>
                Bid <b className="m">{shownPrice(last.bid)}</b> Ask{' '}
                <b className="m">{shownPrice(last.ask)}</b>
              </>
            )}
            {last.volume !== null && (
              <span className="h">
                Traded today <b className="m">{qty(instrument, last.volume)}</b>
              </span>
            )}
          </span>
        )}
      </div>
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
          No ticks yet. Each one shows here the moment it comes, while {instrument.exchange} is open and FYERS
          is logged in.
        </p>
      )}
    </section>
  )
}
