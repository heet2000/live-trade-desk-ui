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
  rMultiple,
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

export const Side = ({ t }: { t: Pick<LiveTrade, 'side'> }) => (
  <span className={`lv-sd${t.side === 'sell' ? ' s' : ''}`}>
    <Ico name={t.side === 'buy' ? 'up' : 'dn'} size={12} />
    {t.side === 'buy' ? 'Buy' : 'Sell'}
  </span>
)

interface Props {
  inst: LiveInstrument
  stale: boolean
  tz: string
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
  onFilter: (g: string | null) => void
  onSort: () => void
  onSelect: (tradeKey: string) => void
  onClose: (t: LiveTrade) => void
  onRowMenu: (t: LiveTrade, el: Element) => void
  onCloseAll: () => void
  onHide: () => void
  onDragStop: (t: LiveTrade, stop: number) => void
  onDragEnd: (t: LiveTrade) => void
}

export function InstrumentView(p: Props) {
  const { inst, stale } = p
  // P&L of each trade in the previous snapshot: a change since then flashes the cell once.
  const [seen, setSeen] = useState({ inst, before: new Map<string, number>(), n: 0 })
  if (seen.inst !== inst)
    setSeen({
      inst,
      before: new Map(seen.inst.trades.map((t) => [t.tradeKey, pnl(seen.inst, t)])),
      n: seen.n + 1,
    })
  const prev = seen.before
  const n = inst.trades.length
  const v = total(inst)
  const risk = ifStopsHit(inst)

  if (!n) {
    return (
      <>
        <Head label="Open P&L, no trades" value={0} stale={stale}>
          <PriceFact inst={inst} />
          <Fact label="Booked today" value={inr(inst.bookedToday)} cls={tone(inst.bookedToday)} />
        </Head>
        {p.banner}
        <div className="lv-body">
          <div className="lv-scr">
            {p.chart}
            <Empty title={`No open trades in ${inst.name}`} slim>
              <p>
                {inst.closedToday.length ? `You booked ${inr(inst.bookedToday)} here today. ` : ''}
                {p.chartOnly
                  ? 'No strategy trades it: this tab is for its live chart.'
                  : 'This tab fills again when a strategy opens a trade.'}{' '}
                Hide it if you are done.
              </p>
              <span style={{ display: 'flex', gap: 12 }}>
                <button type="button" className="btn2" onClick={p.onHide}>
                  Hide tab
                </button>
              </span>
            </Empty>
            {p.tape}
            {inst.closedToday.length > 0 && <ClosedToday rows={closedRows(inst, false)} tz={p.tz} />}
          </div>
        </div>
      </>
    )
  }

  const gs = groups(inst.trades)
  const rows = sortRows(
    inst,
    p.filter ? inst.trades.filter((t) => t.strategyName === p.filter) : inst.trades,
    p.sort,
  )
  const [lo, hi] = priceRange(inst)
  const XN = (x: number) => ((x - lo) / (hi - lo)) * 100
  const X = (x: number) => `${XN(x).toFixed(2)}%`
  const step = axisStep(lo, hi)
  const ticks: number[] = []
  for (let x = Math.ceil(lo / step) * step; x < hi; x += step) {
    if (Math.abs(XN(x) - XN(inst.last)) > 11 && XN(x) < 96 && XN(x) > 3) ticks.push(x)
  }
  const bought = rows.reduce((a, t) => a + (t.side === 'buy' ? t.qty : 0), 0)
  const sold = rows.reduce((a, t) => a + (t.side === 'sell' ? t.qty : 0), 0)
  const net = bought - sold
  const shown = total(inst, rows)
  const flashKey = seen.n % 2 // another class name replays the animation

  const dragStart = (e: ReactPointerEvent<HTMLElement>, t: LiveTrade) => {
    e.preventDefault()
    e.stopPropagation()
    const track = e.currentTarget.parentElement
    if (!track) return
    const rect = track.getBoundingClientRect()
    const at = (x: number) => toTick(inst, lo + ((x - rect.left) / rect.width) * (hi - lo))
    p.onDragStop(t, at(e.clientX))
    const move = (ev: PointerEvent) => {
      p.onDragStop(t, at(ev.clientX))
    }
    const up = () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      p.onDragEnd(t)
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
  }

  const label =
    p.progress && p.progress.sent > 1
      ? `Closing ${String(p.progress.done)} of ${String(p.progress.sent)}`
      : null

  return (
    <>
      <Head
        label={`Open P&L, ${trades(n)}`}
        value={v}
        stale={stale}
        action={
          label ? (
            <button type="button" className="btn-danger" disabled>
              {label}
            </button>
          ) : (
            <button type="button" className="btn-danger" onClick={p.onCloseAll}>
              {n > 1 ? `Close all ${String(n)} trades` : 'Close trade'}
            </button>
          )
        }
      >
        <PriceFact inst={inst} />
        <Fact label="Booked today" value={inr(inst.bookedToday)} cls={tone(inst.bookedToday)} />
        <Fact label="If every stop hits" value={inr(risk)} cls={tone(risk)} />
      </Head>
      {label && p.progress && (
        <div
          className="lv-prog"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={p.progress.sent}
          aria-valuenow={p.progress.done}
        >
          <i style={{ width: `${String((p.progress.done / p.progress.sent) * 100)}%` }} />
        </div>
      )}
      {p.banner}
      <div className="lv-body">
        <div className="lv-scr">
          {p.chart}
          <div className="lv-fl" role="toolbar" aria-label="Filter by strategy">
            <button
              type="button"
              className="lv-chip"
              aria-pressed={!p.filter}
              onClick={() => {
                p.onFilter(null)
              }}
            >
              All <span className="m mut">{n}</span>
            </button>
            {gs.map(([g, list]) => {
              const x = total(inst, list)
              return (
                <button
                  key={g}
                  type="button"
                  className="lv-chip"
                  aria-pressed={p.filter === g}
                  onClick={() => {
                    p.onFilter(g)
                  }}
                >
                  {g} <span className="m mut">{list.length}</span>
                  <span className={`m ${tone(x)}`}>{inr(x)}</span>
                </button>
              )
            })}
            <span className="grow" />
            <span className="lv-feed">
              <i className="lv-dot" />
              {stale ? 'Prices stopped' : 'Live prices'}
            </span>
            <button
              type="button"
              className="lv-sel"
              onClick={p.onSort}
              aria-label={`Sort: ${SORT_LABEL[p.sort]}`}
            >
              {SORT_LABEL[p.sort]}
              <Ico name="down" size={14} />
            </button>
          </div>
          <div className="lv-g lv-th">
            <span>Trade</span>
            <span className="e o">Entry</span>
            <span className="e o">Stop</span>
            <span className="e o">Target</span>
            <i />
            <div className="lv-ax" aria-hidden="true">
              {ticks.map((x) => (
                <span key={x} className="m" style={{ left: X(x) }}>
                  {price(x, 0)}
                </span>
              ))}
              <span className="now m" style={{ left: X(inst.last) }}>
                {price(inst.last, inst.priceDecimals)}
              </span>
            </div>
            <i />
            <span className="e" style={{ paddingRight: 6 }}>
              Live P&amp;L
            </span>
            <span className="e">R</span>
            <i className="o" />
          </div>
          <div className="lv-rows">
            {rows.map((t) => {
              const value = pnl(inst, t)
              const before = prev.get(t.tradeKey)
              const flash =
                !stale && before !== undefined && before !== value
                  ? `${value > before ? 'up' : 'dn'}${String(flashKey)}`
                  : ''
              const r = rMultiple(inst, t)
              const editing = p.edit?.tradeKey === t.tradeKey ? p.edit : null
              const typed = editing ? Number.parseFloat(editing.stopText.replace(/,/g, '')) : Number.NaN
              const moved = editing && Number.isFinite(typed) && typed !== t.stop ? typed : null
              const sl = moved ?? t.stop
              const a = XN(sl)
              const b = t.target !== null ? XN(t.target) : t.side === 'buy' ? 100 : 0
              const e = XN(t.entry)
              const l = XN(inst.last)
              const closing = p.closing.has(t.tradeKey) || t.status === 'closing'
              const bad = t.status === 'close_failed'
              return (
                <div
                  key={t.tradeKey}
                  className={`lv-g lv-row${bad ? ' bad' : ''}${closing ? ' done' : ''}${p.fresh.has(t.tradeKey) ? ' fresh' : ''}`}
                  data-k={t.tradeKey}
                  role="button"
                  tabIndex={0}
                  aria-current={p.selected === t.tradeKey}
                  aria-label={`${tradeName(inst, t)}, ${inr(value)}`}
                  onClick={() => {
                    p.onSelect(t.tradeKey)
                  }}
                  onKeyDown={(ev) => {
                    if (ev.target !== ev.currentTarget) return
                    if (ev.key === 'Enter' || ev.key === ' ') {
                      ev.preventDefault()
                      p.onSelect(t.tradeKey)
                    }
                  }}
                >
                  <div className="lv-who">
                    <Side t={t} />
                    <div>
                      <b>
                        {qty(inst, t.qty)}&ensp;{t.strategyName}
                      </b>
                      <span className={bad ? 'neg' : ''}>
                        {bad ? (t.statusMessage ?? 'Still open, close failed') : when(t.openedAt, p.tz)}
                      </span>
                    </div>
                  </div>
                  <span className="m e o">{price(t.entry, inst.priceDecimals)}</span>
                  <span className="m e o">{price(sl, inst.priceDecimals)}</span>
                  <span className={`${t.target !== null ? 'm' : 'mut'} e o`}>
                    {t.target !== null ? price(t.target, inst.priceDecimals) : 'Trailing'}
                  </span>
                  <i className="gp" />
                  <div className="trw">
                    <div className="lv-tr">
                      <i
                        className="ln"
                        style={{ left: `${String(Math.min(a, b))}%`, width: `${String(Math.abs(b - a))}%` }}
                      />
                      <i
                        className={`pl ${value < 0 ? 'bneg' : 'bpos'}`}
                        style={{ left: `${String(Math.min(e, l))}%`, width: `${String(Math.abs(l - e))}%` }}
                      />
                      {moved !== null && <i className="old" style={{ left: `${String(XN(t.stop))}%` }} />}
                      {t.can.editLevels && (
                        <i
                          className="hit"
                          title="Drag to move the stop"
                          style={{ left: `${String(a)}%` }}
                          onPointerDown={(ev) => {
                            if (ev.button === 0) dragStart(ev, t)
                          }}
                          onClick={(ev) => {
                            ev.stopPropagation()
                          }}
                        />
                      )}
                      <i className="sl" style={{ left: `${String(a)}%` }} />
                      {t.target !== null && <i className="tp" style={{ left: `${String(b)}%` }} />}
                      <i className="en" style={{ left: `${String(e)}%` }} />
                      {moved !== null && (
                        <span className="tag m" style={{ left: `${String(a)}%` }}>
                          {price(moved, inst.priceDecimals)}
                        </span>
                      )}
                    </div>
                  </div>
                  <i className="gp" />
                  <span className="e">
                    <span className={`m lv-pv ${stale ? 'mut' : tone(value)} ${flash}`}>{inr(value)}</span>
                  </span>
                  <span className="m e rr">
                    {r < 0 ? '−' : '+'}
                    {Math.abs(r).toFixed(1)}
                  </span>
                  <div className="lv-act o">
                    {closing ? (
                      <span className="btn2" style={{ opacity: 0.7 }}>
                        Closing
                      </span>
                    ) : t.can.close ? (
                      <button
                        type="button"
                        className="btn2"
                        aria-label={`Close ${tradeName(inst, t)}`}
                        onClick={(ev) => {
                          ev.stopPropagation()
                          p.onClose(t)
                        }}
                      >
                        {bad ? 'Retry' : 'Close'}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="lv-ib"
                      aria-label={`More for ${tradeName(inst, t)}`}
                      aria-haspopup="menu"
                      onClick={(ev) => {
                        ev.stopPropagation()
                        p.onRowMenu(t, ev.currentTarget)
                      }}
                    >
                      <Ico name="dots" />
                    </button>
                  </div>
                </div>
              )
            })}
            <div className="lv-g lv-lay" aria-hidden="true">
              <div>
                <i style={{ left: X(inst.last) }} />
              </div>
            </div>
          </div>
          <div className="lv-g lv-ft">
            <div>
              <b>Total of {trades(rows.length)}</b>
              <span className="muted q0">
                {qty(inst, bought)} bought, {qty(inst, sold)} sold,{' '}
                {net ? `net ${qty(inst, Math.abs(net))} ${net > 0 ? 'long' : 'short'}` : 'flat'}
              </span>
            </div>
            <span className={`m e ${stale ? 'mut' : tone(shown)}`}>{inr(shown)}</span>
          </div>
          {p.tape}
          {n < 8 && <ClosedToday rows={closedRows(inst, false)} tz={p.tz} />}
        </div>
        {p.side}
      </div>
    </>
  )
}
