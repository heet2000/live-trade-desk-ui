import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { api } from '@desk/api-client'
import type { LiveInstrument, LiveTrade } from '@desk/live-stream'
import { Ico } from '@desk/ui-kit'
import { checkEdit, editFor, type Edit } from './edit'
import { Side } from './InstrumentView'
import { historyText, inr, pnl, pnlAt, price, qty, rMultiple, tone, when } from './model'

interface PricePoint {
  t: string
  p: number
}

/** Price of the instrument since the trade opened (contract section 3.7); optional: without it no line. */
function usePrices(tradeKey: string, tick: number) {
  return useQuery({
    queryKey: ['live', 'prices', tradeKey, Math.floor(tick / 60_000)],
    queryFn: () =>
      api<{ points: PricePoint[] }>(`/api/v1/live/trades/${encodeURIComponent(tradeKey)}/prices?points=60`),
    retry: false,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  })
}

export function SidePanel({
  inst,
  trade: t,
  edit,
  saving,
  tz,
  tick,
  onEdit,
  onCancelEdit,
  onSave,
  onClosePart,
  onClose,
  onDismiss,
}: {
  inst: LiveInstrument
  trade: LiveTrade
  edit: Edit | null
  saving: boolean
  tz: string
  tick: number
  onEdit: (e: Edit) => void
  onCancelEdit: () => void
  onSave: () => void
  onClosePart: () => void
  onClose: () => void
  onDismiss: () => void
}) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[data-close-panel]')?.focus({ preventScroll: true })
  }, [t.tradeKey])
  const prices = usePrices(t.tradeKey, tick)
  const value = pnl(inst, t)
  const r = rMultiple(inst, t)
  const c = edit ? checkEdit(inst, t, edit) : null
  const sl = c?.stopOk ? c.stop : t.stop
  const tp = c?.targetOk ? c.target : t.target
  const dirty = !!edit && !!c && (c.stop !== t.stop || c.target !== t.target)

  // chart: price since entry, with entry, stop, target and the live price as labelled lines
  const pts = (prices.data?.points ?? []).map((x) => x.p)
  const levels = [t.entry, inst.last, sl, tp ?? inst.last, ...pts]
  const lo0 = Math.min(...levels)
  const hi0 = Math.max(...levels)
  const pad = (hi0 - lo0) * 0.1 || 1
  const lo = lo0 - pad
  const hi = hi0 + pad
  const Y = (x: number) => 150 - ((x - lo) / (hi - lo)) * 150
  const path =
    pts.length > 1
      ? `M${pts.map((x, i) => `${((i / (pts.length - 1)) * 280).toFixed(1)} ${Y(x).toFixed(1)}`).join('L')}`
      : null
  const lines = (
    [
      ['Target', tp, 'var(--pos)'],
      ['Now', inst.last, 'var(--act)'],
      ['Stop', sl, 'var(--neg)'],
      ['Entry', t.entry, 'var(--text-2)'],
    ] as [string, number | null, string][]
  )
    .filter((x): x is [string, number, string] => x[1] !== null)
    .sort((a, b) => b[1] - a[1])
  // label tops, top to bottom, at least 16 px apart so close levels stay readable
  const labelY: number[] = []
  for (const [, v] of lines) labelY.push(Math.max(Y(v), (labelY.at(-1) ?? -99) + 16))

  const stopNote = () => {
    if (c && !c.stopOk)
      return {
        cls: 'neg',
        text: `Must be ${t.side === 'buy' ? 'below' : 'above'} ${price(inst.last, inst.priceDecimals)}`,
      }
    const x = pnlAt(inst, t, sl)
    const base =
      x === 0
        ? 'No gain, no loss if hit'
        : x > 0
          ? `Locks in ${inr(x, false)}`
          : `Loses ${inr(x, false)} if hit`
    const changed = c && c.stop !== t.stop
    return {
      cls: changed ? tone(x) : '',
      text: changed ? `${base}, was ${inr(pnlAt(inst, t, t.stop), false)}` : base,
    }
  }
  const targetNote = () => {
    if (c && !c.targetOk)
      return {
        cls: 'neg',
        text: `Must be ${t.side === 'buy' ? 'above' : 'below'} ${price(inst.last, inst.priceDecimals)}`,
      }
    return {
      cls: '',
      text: tp !== null ? `Makes ${inr(pnlAt(inst, t, tp), false)} if hit` : 'Exits on the trailing stop',
    }
  }
  const sn = stopNote()
  const tn = targetNote()
  const current = edit ?? editFor(inst, t)

  return (
    <aside className="lv-side" aria-label="Trade details" ref={ref}>
      <header>
        <Side t={t} />
        <h2>
          {qty(inst, t.qty)}, {t.strategyName}
        </h2>
        <span className="grow" />
        <button type="button" className="lv-ib" data-close-panel aria-label="Close panel" onClick={onDismiss}>
          <Ico name="x" />
        </button>
      </header>
      <div className="lv-pl0">
        <span className={`m ${tone(value)}`}>{inr(value)}</span>
        <span className="mut">
          {r < 0 ? '−' : '+'}
          {Math.abs(r).toFixed(1)} R, opened {when(t.openedAt, tz).replace('Today, ', '')}
        </span>
      </div>
      <div className="lv-ch" role="img" aria-label="Price since entry with entry, stop and target">
        {path && (
          <svg viewBox="0 0 280 150" preserveAspectRatio="none">
            <path
              d={path}
              fill="none"
              stroke="var(--text)"
              strokeWidth="1.75"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
        {lines.map(([name, v, color], i) => {
          const y = Y(v)
          const ty = labelY[i] ?? y
          return (
            <div key={name} style={{ top: `${y.toFixed(1)}px`, color }}>
              <i />
              <span className="m" style={{ top: `${(ty - y - 8).toFixed(1)}px` }} title={name}>
                {price(v, inst.priceDecimals)}
              </span>
            </div>
          )
        })}
      </div>
      <div className="lv-two">
        <div className="lv-fd">
          <label htmlFor="lv-stop">Stop</label>
          <input
            id="lv-stop"
            className="m"
            inputMode="decimal"
            autoComplete="off"
            disabled={!t.can.editLevels}
            aria-invalid={c ? !c.stopOk : false}
            aria-describedby="lv-stop-note"
            value={current.stopText}
            onChange={(e) => {
              onEdit({ ...current, stopText: e.target.value })
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && dirty && c.stopOk && c.targetOk) onSave()
            }}
          />
          <p id="lv-stop-note" className={sn.cls}>
            {sn.text}
          </p>
        </div>
        <div className="lv-fd">
          <label htmlFor="lv-target">Target</label>
          <input
            id="lv-target"
            className="m"
            inputMode="decimal"
            autoComplete="off"
            placeholder="Trailing"
            disabled={!t.can.editLevels}
            aria-invalid={c ? !c.targetOk : false}
            aria-describedby="lv-target-note"
            value={current.targetText}
            onChange={(e) => {
              onEdit({ ...current, targetText: e.target.value })
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && dirty && c.stopOk && c.targetOk) onSave()
            }}
          />
          <p id="lv-target-note" className={tn.cls}>
            {tn.text}
          </p>
        </div>
      </div>
      {!t.can.editLevels && (
        <p className="muted" style={{ margin: 0 }}>
          This strategy sets its own stop and target.
        </p>
      )}
      <div className="lv-two">
        {edit && dirty ? (
          <>
            <button type="button" className="btn2" onClick={onCancelEdit}>
              Cancel
            </button>
            <button
              type="button"
              className="btn"
              disabled={!c.stopOk || !c.targetOk || saving}
              onClick={onSave}
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn2"
              disabled={t.qty <= 1 || !t.can.closePart}
              title={t.qty <= 1 ? 'Only 1 unit is open' : undefined}
              onClick={onClosePart}
            >
              Close part
            </button>
            <button type="button" className="btn-danger" disabled={!t.can.close} onClick={onClose}>
              Close trade
            </button>
          </>
        )}
      </div>
      <div className="lv-hist">
        <h3>History</h3>
        {t.history
          .slice()
          .reverse()
          .map((h, i) => (
            <div key={`${h.at}-${String(i)}`}>
              <span>{when(h.at, tz)}</span>
              {historyText(inst, t, h)}
            </div>
          ))}
      </div>
    </aside>
  )
}
