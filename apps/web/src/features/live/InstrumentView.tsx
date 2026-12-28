import { useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

import type { LiveInstrument, LiveTrade } from '@desk/live-stream'
import { Ico } from '@desk/ui-kit'
import {
  axisStep,
  closedRows,
  groups,
  ifStopsHit,
  inr,
  pnl,
  price,
  priceRange,
  qty,
  riskMultiple,
  SORT_LABEL,
  sortRows,
  tone,
  total,
  toTick,
  tradeName,
  trades,
  when,
  type SortOrder,
} from './model'
import type { Edit } from './edit'
import { PriceFact } from './LivePrice'
import { ClosedToday, Empty, Fact, Head } from './parts'

export const Side = ({ trade }: { trade: Pick<LiveTrade, 'side'> }) => (
  <span className={`live-side-badge${trade.side === 'sell' ? ' sell-side' : ''}`}>
    <Ico name={trade.side === 'buy' ? 'arrowUp' : 'arrowDown'} size={12} />
    {trade.side === 'buy' ? 'Buy' : 'Sell'}
  </span>
)

interface Props {
  instrument: LiveInstrument
  stale: boolean
  timeZone: string
  filter: string | null
  sort: SortOrder
  selected: string | null
  edit: Edit | null
  /** Trades the user asked to close that are still in the snapshot. */
  closing: Set<string>
  /** "Close all" in flight: how many were sent and how many are gone. */
  progress: { sent: number; done: number } | null
  fresh: Set<string>
  banner: ReactNode
  /** No strategy trades this instrument. */
  chartOnly: boolean
  /** The live chart. */
  chart: ReactNode
  /** The live ticks. */
  tape: ReactNode
  side: ReactNode
  onFilter: (strategyName: string | null) => void
  onSort: () => void
  onSelect: (tradeKey: string) => void
  onClose: (trade: LiveTrade) => void
  onRowMenu: (trade: LiveTrade, element: Element) => void
  onCloseAll: () => void
  onHide: () => void
  onDragStop: (trade: LiveTrade, stop: number) => void
  onDragEnd: (trade: LiveTrade) => void
}

export function InstrumentView(props: Props) {
  const { instrument, stale } = props
  // P&L of each trade in the previous snapshot: a change since then flashes the cell once.
  const [seen, setSeen] = useState({ instrument, before: new Map<string, number>(), flashes: 0 })
  if (seen.instrument !== instrument)
    setSeen({
      instrument,
      before: new Map(seen.instrument.trades.map((trade) => [trade.tradeKey, pnl(seen.instrument, trade)])),
      flashes: seen.flashes + 1,
    })
  const previous = seen.before
  const tradeCount = instrument.trades.length
  const openPnl = total(instrument)
  const risk = ifStopsHit(instrument)

  if (!tradeCount) {
    return (
      <>
        <Head label="Open P&L, no trades" value={0} stale={stale}>
          <PriceFact instrument={instrument} />
          <Fact
            label="Booked today"
            value={inr(instrument.bookedToday)}
            className={tone(instrument.bookedToday)}
          />
        </Head>
        {props.banner}
        <div className="live-body">
          <div className="live-scroll">
            {props.chart}
            <Empty title={`No open trades in ${instrument.name}`} slim>
              <p>
                {instrument.closedToday.length
                  ? `You booked ${inr(instrument.bookedToday)} here today. `
                  : ''}
                {props.chartOnly
                  ? 'No strategy trades this one, so the tab only shows its live chart.'
                  : 'New trades show up here when a strategy opens one.'}{' '}
                You can hide the tab when you are done.
              </p>
              <span style={{ display: 'flex', gap: 12 }}>
                <button type="button" className="button-secondary" onClick={props.onHide}>
                  Hide tab
                </button>
              </span>
            </Empty>
            {props.tape}
            {instrument.closedToday.length > 0 && (
              <ClosedToday rows={closedRows(instrument, false)} timeZone={props.timeZone} />
            )}
          </div>
        </div>
      </>
    )
  }

  const tradeGroups = groups(instrument.trades)
  const rows = sortRows(
    instrument,
    props.filter
      ? instrument.trades.filter((trade) => trade.strategyName === props.filter)
      : instrument.trades,
    props.sort,
  )
  const [low, high] = priceRange(instrument)
  const percentOf = (atPrice: number) => ((atPrice - low) / (high - low)) * 100
  const leftOf = (atPrice: number) => `${percentOf(atPrice).toFixed(2)}%`
  const step = axisStep(low, high)
  const ticks: number[] = []
  for (let mark = Math.ceil(low / step) * step; mark < high; mark += step) {
    if (
      Math.abs(percentOf(mark) - percentOf(instrument.last)) > 11 &&
      percentOf(mark) < 96 &&
      percentOf(mark) > 3
    )
      ticks.push(mark)
  }
  const bought = rows.reduce((sum, trade) => sum + (trade.side === 'buy' ? trade.qty : 0), 0)
  const sold = rows.reduce((sum, trade) => sum + (trade.side === 'sell' ? trade.qty : 0), 0)
  const net = bought - sold
  const shown = total(instrument, rows)
  const flashTurn = seen.flashes % 2 ? 'odd' : 'even' // another class name replays the animation

  const dragStart = (event: ReactPointerEvent<HTMLElement>, trade: LiveTrade) => {
    event.preventDefault()
    event.stopPropagation()
    const track = event.currentTarget.parentElement
    if (!track) return
    const rect = track.getBoundingClientRect()
    const priceAt = (clientX: number) =>
      toTick(instrument, low + ((clientX - rect.left) / rect.width) * (high - low))
    props.onDragStop(trade, priceAt(event.clientX))
    const move = (event: PointerEvent) => {
      props.onDragStop(trade, priceAt(event.clientX))
    }
    const release = () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', release)
      props.onDragEnd(trade)
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', release)
  }

  const label =
    props.progress && props.progress.sent > 1
      ? `Closing ${String(props.progress.done)} of ${String(props.progress.sent)}`
      : null

  return (
    <>
      <Head
        label={`Open P&L, ${trades(tradeCount)}`}
        value={openPnl}
        stale={stale}
        action={
          label ? (
            <button type="button" className="button-danger" disabled>
              {label}
            </button>
          ) : (
            <button type="button" className="button-danger" onClick={props.onCloseAll}>
              {tradeCount > 1 ? `Close all ${String(tradeCount)} trades` : 'Close trade'}
            </button>
          )
        }
      >
        <PriceFact instrument={instrument} />
        <Fact
          label="Booked today"
          value={inr(instrument.bookedToday)}
          className={tone(instrument.bookedToday)}
        />
        <Fact label="If every stop hits" value={inr(risk)} className={tone(risk)} />
      </Head>
      {label && props.progress && (
        <div
          className="live-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={props.progress.sent}
          aria-valuenow={props.progress.done}
        >
          <i style={{ width: `${String((props.progress.done / props.progress.sent) * 100)}%` }} />
        </div>
      )}
      {props.banner}
      <div className="live-body">
        <div className="live-scroll">
          {props.chart}
          <div className="live-filters" role="toolbar" aria-label="Filter by strategy">
            <button
              type="button"
              className="live-chip"
              aria-pressed={!props.filter}
              onClick={() => {
                props.onFilter(null)
              }}
            >
              All <span className="number dimmed">{tradeCount}</span>
            </button>
            {tradeGroups.map(([strategyName, list]) => {
              const groupTotal = total(instrument, list)
              return (
                <button
                  key={strategyName}
                  type="button"
                  className="live-chip"
                  aria-pressed={props.filter === strategyName}
                  onClick={() => {
                    props.onFilter(strategyName)
                  }}
                >
                  {strategyName} <span className="number dimmed">{list.length}</span>
                  <span className={`number ${tone(groupTotal)}`}>{inr(groupTotal)}</span>
                </button>
              )
            })}
            <span className="grow" />
            <span className="live-feed">
              <i className="live-dot" />
              {stale ? 'Prices stopped' : 'Live prices'}
            </span>
            <button
              type="button"
              className="live-select"
              onClick={props.onSort}
              aria-label={`Sort: ${SORT_LABEL[props.sort]}`}
            >
              {SORT_LABEL[props.sort]}
              <Ico name="down" size={14} />
            </button>
          </div>
          <div className="live-grid live-column-heads">
            <span>Trade</span>
            <span className="align-end wide-only">Entry</span>
            <span className="align-end wide-only">Stop</span>
            <span className="align-end wide-only">Target</span>
            <i />
            <div className="live-axis" aria-hidden="true">
              {ticks.map((mark) => (
                <span key={mark} className="number" style={{ left: leftOf(mark) }}>
                  {price(mark, 0)}
                </span>
              ))}
              <span className="now number" style={{ left: leftOf(instrument.last) }}>
                {price(instrument.last, instrument.priceDecimals)}
              </span>
            </div>
            <i />
            <span className="align-end" style={{ paddingRight: 6 }}>
              Live P&amp;L
            </span>
            <span className="align-end">R</span>
            <i className="wide-only" />
          </div>
          <div className="live-rows">
            {rows.map((trade) => {
              const value = pnl(instrument, trade)
              const before = previous.get(trade.tradeKey)
              const flash =
                !stale && before !== undefined && before !== value
                  ? `${value > before ? 'rise' : 'fall'}-${flashTurn}`
                  : ''
              const multiple = riskMultiple(instrument, trade)
              const editing = props.edit?.tradeKey === trade.tradeKey ? props.edit : null
              const typed = editing ? Number.parseFloat(editing.stopText.replace(/,/g, '')) : Number.NaN
              const moved = editing && Number.isFinite(typed) && typed !== trade.stop ? typed : null
              const stopLoss = moved ?? trade.stop
              const stopPercent = percentOf(stopLoss)
              const targetPercent =
                trade.target !== null ? percentOf(trade.target) : trade.side === 'buy' ? 100 : 0
              const entryPercent = percentOf(trade.entry)
              const lastPercent = percentOf(instrument.last)
              const closing = props.closing.has(trade.tradeKey) || trade.status === 'closing'
              const bad = trade.status === 'close_failed'
              return (
                <div
                  key={trade.tradeKey}
                  className={`live-grid live-row${bad ? ' bad' : ''}${closing ? ' done' : ''}${props.fresh.has(trade.tradeKey) ? ' fresh' : ''}`}
                  data-k={trade.tradeKey}
                  role="button"
                  tabIndex={0}
                  aria-current={props.selected === trade.tradeKey}
                  aria-label={`${tradeName(instrument, trade)}, ${inr(value)}`}
                  onClick={() => {
                    props.onSelect(trade.tradeKey)
                  }}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      props.onSelect(trade.tradeKey)
                    }
                  }}
                >
                  <div className="live-trade-name">
                    <Side trade={trade} />
                    <div>
                      <b>
                        {qty(instrument, trade.qty)}&ensp;{trade.strategyName}
                      </b>
                      <span className={bad ? 'negative' : ''}>
                        {bad
                          ? (trade.statusMessage ?? 'Still open, close failed')
                          : when(trade.openedAt, props.timeZone)}
                      </span>
                    </div>
                  </div>
                  <span className="number align-end wide-only">
                    {price(trade.entry, instrument.priceDecimals)}
                  </span>
                  <span className="number align-end wide-only">
                    {price(stopLoss, instrument.priceDecimals)}
                  </span>
                  <span className={`${trade.target !== null ? 'number' : 'dimmed'} align-end wide-only`}>
                    {trade.target !== null ? price(trade.target, instrument.priceDecimals) : 'Trailing'}
                  </span>
                  <i className="grid-gap" />
                  <div className="track-cell">
                    <div className="live-track">
                      <i
                        className="track-line"
                        style={{
                          left: `${String(Math.min(stopPercent, targetPercent))}%`,
                          width: `${String(Math.abs(targetPercent - stopPercent))}%`,
                        }}
                      />
                      <i
                        className={`profit-bar ${value < 0 ? 'loss-fill' : 'gain-fill'}`}
                        style={{
                          left: `${String(Math.min(entryPercent, lastPercent))}%`,
                          width: `${String(Math.abs(lastPercent - entryPercent))}%`,
                        }}
                      />
                      {moved !== null && (
                        <i
                          className="first-stop-mark"
                          style={{ left: `${String(percentOf(trade.stop))}%` }}
                        />
                      )}
                      {trade.can.editLevels && (
                        <i
                          className="hit"
                          title="Drag to move the stop"
                          style={{ left: `${String(stopPercent)}%` }}
                          onPointerDown={(event) => {
                            if (event.button === 0) dragStart(event, trade)
                          }}
                          onClick={(event) => {
                            event.stopPropagation()
                          }}
                        />
                      )}
                      <i className="stop-mark" style={{ left: `${String(stopPercent)}%` }} />
                      {trade.target !== null && (
                        <i className="target-mark" style={{ left: `${String(targetPercent)}%` }} />
                      )}
                      <i className="entry-mark" style={{ left: `${String(entryPercent)}%` }} />
                      {moved !== null && (
                        <span className="tag number" style={{ left: `${String(stopPercent)}%` }}>
                          {price(moved, instrument.priceDecimals)}
                        </span>
                      )}
                    </div>
                  </div>
                  <i className="grid-gap" />
                  <span className="align-end">
                    <span className={`number live-profit ${stale ? 'dimmed' : tone(value)} ${flash}`}>
                      {inr(value)}
                    </span>
                  </span>
                  <span className="number align-end risk-multiple">
                    {multiple < 0 ? '−' : '+'}
                    {Math.abs(multiple).toFixed(1)}
                  </span>
                  <div className="live-actions wide-only">
                    {closing ? (
                      <span className="button-secondary" style={{ opacity: 0.7 }}>
                        Closing
                      </span>
                    ) : trade.can.close ? (
                      <button
                        type="button"
                        className="button-secondary"
                        aria-label={`Close ${tradeName(instrument, trade)}`}
                        onClick={(event) => {
                          event.stopPropagation()
                          props.onClose(trade)
                        }}
                      >
                        {bad ? 'Retry' : 'Close'}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="live-icon-button"
                      aria-label={`More for ${tradeName(instrument, trade)}`}
                      aria-haspopup="menu"
                      onClick={(event) => {
                        event.stopPropagation()
                        props.onRowMenu(trade, event.currentTarget)
                      }}
                    >
                      <Ico name="dots" />
                    </button>
                  </div>
                </div>
              )
            })}
            <div className="live-grid live-price-layer" aria-hidden="true">
              <div>
                <i style={{ left: leftOf(instrument.last) }} />
              </div>
            </div>
          </div>
          <div className="live-grid live-footer">
            <div>
              <b>Total of {trades(rows.length)}</b>
              <span className="muted footer-note">
                {qty(instrument, bought)} bought, {qty(instrument, sold)} sold,{' '}
                {net ? `net ${qty(instrument, Math.abs(net))} ${net > 0 ? 'long' : 'short'}` : 'flat'}
              </span>
            </div>
            <span className={`number align-end ${stale ? 'dimmed' : tone(shown)}`}>{inr(shown)}</span>
          </div>
          {props.tape}
          {tradeCount < 8 && <ClosedToday rows={closedRows(instrument, false)} timeZone={props.timeZone} />}
        </div>
        {props.side}
      </div>
    </>
  )
}
