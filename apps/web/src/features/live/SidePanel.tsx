import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { api } from '@desk/api-client'
import type { LiveInstrument, LivePrices, LiveTrade } from '@desk/live-stream'
import { Ico } from '@desk/ui-kit'
import { checkEdit, editFor, type Edit } from './edit'
import { Side } from './InstrumentView'
import { historyText, inr, pnl, pnlAt, price, qty, rMultiple, tone, when } from './model'

/** Price of the instrument since the trade opened (GET /api/v1/live/trades/{key}/prices); optional: without it no line. */
function usePrices(tradeKey: string, tick: number) {
  return useQuery({
    queryKey: ['live', 'prices', tradeKey, Math.floor(tick / 60_000)],
    queryFn: () => api<LivePrices>(`/api/v1/live/trades/${encodeURIComponent(tradeKey)}/prices?points=60`),
    retry: false,
    staleTime: 60_000,
    placeholderData: (previous) => previous,
  })
}

export function SidePanel({
  instrument,
  trade,
  edit,
  saving,
  timeZone,
  tick,
  onEdit,
  onCancelEdit,
  onSave,
  onClosePart,
  onClose,
  onDismiss,
}: {
  instrument: LiveInstrument
  trade: LiveTrade
  edit: Edit | null
  saving: boolean
  timeZone: string
  tick: number
  onEdit: (edit: Edit) => void
  onCancelEdit: () => void
  onSave: () => void
  onClosePart: () => void
  onClose: () => void
  onDismiss: () => void
}) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[data-close-panel]')?.focus({ preventScroll: true })
  }, [trade.tradeKey])
  const prices = usePrices(trade.tradeKey, tick)
  const value = pnl(instrument, trade)
  const multiple = rMultiple(instrument, trade)
  const check = edit ? checkEdit(instrument, trade, edit) : null
  const stopLoss = check?.stopOk ? check.stop : trade.stop
  const takeProfit = check?.targetOk ? check.target : trade.target
  const dirty = !!edit && !!check && (check.stop !== trade.stop || check.target !== trade.target)

  // chart: price since entry, with entry, stop, target and the live price as labelled lines
  const pastPrices = (prices.data?.points ?? []).map((point) => point.p)
  const levels = [trade.entry, instrument.last, stopLoss, takeProfit ?? instrument.last, ...pastPrices]
  const lowest = Math.min(...levels)
  const highest = Math.max(...levels)
  const pad = (highest - lowest) * 0.1 || 1
  const low = lowest - pad
  const high = highest + pad
  const topOf = (atPrice: number) => 150 - ((atPrice - low) / (high - low)) * 150
  const path =
    pastPrices.length > 1
      ? `M${pastPrices.map((atPrice, index) => `${((index / (pastPrices.length - 1)) * 280).toFixed(1)} ${topOf(atPrice).toFixed(1)}`).join('L')}`
      : null
  const lines = (
    [
      ['Target', takeProfit, 'var(--pos)'],
      ['Now', instrument.last, 'var(--act)'],
      ['Stop', stopLoss, 'var(--neg)'],
      ['Entry', trade.entry, 'var(--text-2)'],
    ] as [string, number | null, string][]
  )
    .filter((line): line is [string, number, string] => line[1] !== null)
    .sort((first, second) => second[1] - first[1])
  // label tops, top to bottom, at least 16 px apart so close levels stay readable
  const labelY: number[] = []
  for (const [, linePrice] of lines) labelY.push(Math.max(topOf(linePrice), (labelY.at(-1) ?? -99) + 16))

  const stopNote = () => {
    if (check && !check.stopOk)
      return {
        className: 'neg',
        text: `Must be ${trade.side === 'buy' ? 'below' : 'above'} ${price(instrument.last, instrument.priceDecimals)}`,
      }
    const atStop = pnlAt(instrument, trade, stopLoss)
    const base =
      atStop === 0
        ? 'No gain, no loss if hit'
        : atStop > 0
          ? `Locks in ${inr(atStop, false)}`
          : `Loses ${inr(atStop, false)} if hit`
    const changed = check && check.stop !== trade.stop
    return {
      className: changed ? tone(atStop) : '',
      text: changed ? `${base}, was ${inr(pnlAt(instrument, trade, trade.stop), false)}` : base,
    }
  }
  const targetNote = () => {
    if (check && !check.targetOk)
      return {
        className: 'neg',
        text: `Must be ${trade.side === 'buy' ? 'above' : 'below'} ${price(instrument.last, instrument.priceDecimals)}`,
      }
    return {
      className: '',
      text:
        takeProfit !== null
          ? `Makes ${inr(pnlAt(instrument, trade, takeProfit), false)} if hit`
          : 'Exits on the trailing stop',
    }
  }
  const stopHint = stopNote()
  const targetHint = targetNote()
  const current = edit ?? editFor(instrument, trade)

  return (
    <aside className="lv-side" aria-label="Trade details" ref={ref}>
      <header>
        <Side trade={trade} />
        <h2>
          {qty(instrument, trade.qty)}, {trade.strategyName}
        </h2>
        <span className="grow" />
        <button type="button" className="lv-ib" data-close-panel aria-label="Close panel" onClick={onDismiss}>
          <Ico name="x" />
        </button>
      </header>
      <div className="lv-pl0">
        <span className={`m ${tone(value)}`}>{inr(value)}</span>
        <span className="mut">
          {multiple < 0 ? '−' : '+'}
          {Math.abs(multiple).toFixed(1)} R, opened {when(trade.openedAt, timeZone).replace('Today, ', '')}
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
        {lines.map(([name, linePrice, color], index) => {
          const y = topOf(linePrice)
          const labelTop = labelY[index] ?? y
          return (
            <div key={name} style={{ top: `${y.toFixed(1)}px`, color }}>
              <i />
              <span className="m" style={{ top: `${(labelTop - y - 8).toFixed(1)}px` }} title={name}>
                {price(linePrice, instrument.priceDecimals)}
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
            disabled={!trade.can.editLevels}
            aria-invalid={check ? !check.stopOk : false}
            aria-describedby="lv-stop-note"
            value={current.stopText}
            onChange={(event) => {
              onEdit({ ...current, stopText: event.target.value })
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && dirty && check.stopOk && check.targetOk) onSave()
            }}
          />
          <p id="lv-stop-note" className={stopHint.className}>
            {stopHint.text}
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
            disabled={!trade.can.editLevels}
            aria-invalid={check ? !check.targetOk : false}
            aria-describedby="lv-target-note"
            value={current.targetText}
            onChange={(event) => {
              onEdit({ ...current, targetText: event.target.value })
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && dirty && check.stopOk && check.targetOk) onSave()
            }}
          />
          <p id="lv-target-note" className={targetHint.className}>
            {targetHint.text}
          </p>
        </div>
      </div>
      {!trade.can.editLevels && (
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
              disabled={!check.stopOk || !check.targetOk || saving}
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
              disabled={trade.qty <= 1 || !trade.can.closePart}
              title={trade.qty <= 1 ? 'Only 1 unit is open' : undefined}
              onClick={onClosePart}
            >
              Close part
            </button>
            <button type="button" className="btn-danger" disabled={!trade.can.close} onClick={onClose}>
              Close trade
            </button>
          </>
        )}
      </div>
      <div className="lv-hist">
        <h3>History</h3>
        {trade.history
          .slice()
          .reverse()
          .map((entry, index) => (
            <div key={`${entry.at}-${String(index)}`}>
              <span>{when(entry.at, timeZone)}</span>
              {historyText(instrument, trade, entry)}
            </div>
          ))}
      </div>
    </aside>
  )
}
