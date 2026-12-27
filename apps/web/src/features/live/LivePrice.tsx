import { memo, useState } from 'react'

import type { LiveInstrument, LiveTicks } from '@desk/live-stream'
import { Ico } from '@desk/ui-kit'
import { price, qty, signed, tickTime } from './model'
import { Fact } from './parts'

/** The live price in the header. It flashes green or red each time it moves. */
export function PriceFact({ inst }: { inst: LiveInstrument }) {
  const [seen, setSeen] = useState({ last: inst.last, flash: '', n: 0 })
  if (seen.last !== inst.last) {
    const n = seen.n + 1 // up0, up1, up0, ...: another class name replays the animation
    setSeen({ last: inst.last, flash: `${inst.last > seen.last ? 'up' : 'dn'}${String(n % 2)}`, n })
  }
  return (
    <Fact
      label={inst.description}
      value={price(inst.last, inst.priceDecimals)}
      cls={`lv-px ${seen.flash}`}
      extra={
        <i className={`m ${inst.changeToday < 0 ? 'neg' : 'pos'}`}>
          {signed(inst.changeToday, inst.priceDecimals)} today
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
        {move ? <Ico name={move > 0 ? 'up' : 'dn'} size={12} /> : null}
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
  inst,
  ticks,
  tz,
  now,
}: {
  inst: LiveInstrument
  ticks: LiveTicks | undefined
  tz: string
  now: number
}) {
  const last = ticks?.last
  const p = (x: number | null | undefined) => (x ? price(x, inst.priceDecimals) : '–')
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
            {live ? 'Live' : `Last tick ${tickTime(last.at, tz, today).slice(0, -4)}`}
          </span>
        )}
        <span className="grow" />
        {last && (
          <span className="ba">
            {(last.bid ?? last.ask) !== null && (
              <>
                Bid <b className="m">{p(last.bid)}</b> Ask <b className="m">{p(last.ask)}</b>
              </>
            )}
            {last.volume !== null && (
              <span className="h">
                Traded today <b className="m">{qty(inst, last.volume)}</b>
              </span>
            )}
          </span>
        )}
      </div>
      {rows.length ? (
        <ol tabIndex={0} aria-label="Trades on the exchange, newest first">
          {rows
            .map((t, i) => {
              const before = rows[i - 1]
              const move = before ? t.price - before.price : 0
              return (
                <TapeRow
                  key={t.id}
                  time={tickTime(t.at, tz, today)}
                  last={t.price}
                  move={move}
                  decimals={inst.priceDecimals}
                  amount={t.qty ? qty(inst, t.qty) : ''}
                />
              )
            })
            .reverse()}
        </ol>
      ) : (
        <p>
          No ticks yet. Each one shows here the moment it comes, while {inst.exchange} is open and FYERS is
          logged in.
        </p>
      )}
    </section>
  )
}
