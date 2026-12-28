import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { api } from '@desk/api-client'
import type { LiveInstrument, LivePrices, LiveTrade } from '@desk/live-stream'
import { Button, Columns, IconButton, TextField } from '@desk/ui-kit'
import { checkEdit, editFor, type Edit } from './levelEdit'
import {
  canStopToEntry,
  historyText,
  inr,
  pnl,
  pnlAt,
  price,
  qty,
  riskMultiple,
  signed,
  tone,
  when,
} from './tradeNumbers'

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
  onStopToEntry,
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
  onStopToEntry: () => void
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
  const multiple = riskMultiple(instrument, trade)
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
        className: 'negative',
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
        className: 'negative',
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
    <aside className="trade-panel" aria-label="Trade details" ref={ref}>
      <header>
        <h2 data-side={trade.side}>
          <span className="side-word">{trade.side === 'buy' ? 'Buy' : 'Sell'}</span>{' '}
          {qty(instrument, trade.qty)}, {trade.strategyName}
        </h2>
        <span className="grow" />
        <IconButton label="Close panel" icon="x" data-close-panel onClick={onDismiss} />
      </header>
      <div className="trade-panel-total">
        <span className={`number ${tone(value)}`}>{inr(value)}</span>
        <span className="dimmed">
          {signed(multiple, 2)}R, opened {when(trade.openedAt, timeZone).replace('Today, ', '')}
        </span>
      </div>
      <div className="trade-sparkline" role="img" aria-label="Price since entry with entry, stop and target">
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
              <span className="number" style={{ top: `${(labelTop - y - 8).toFixed(1)}px` }} title={name}>
                {price(linePrice, instrument.priceDecimals)}
              </span>
            </div>
          )
        })}
      </div>
      <Columns>
        <TextField
          label="Stop"
          mono
          inputMode="decimal"
          autoComplete="off"
          disabled={!trade.can.editLevels}
          invalid={check ? !check.stopOk : false}
          note={stopHint.text}
          noteTone={stopHint.className}
          value={current.stopText}
          onChange={(event) => {
            onEdit({ ...current, stopText: event.target.value })
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && dirty && check.stopOk && check.targetOk) onSave()
          }}
        />
        <TextField
          label="Target"
          mono
          inputMode="decimal"
          autoComplete="off"
          placeholder="Trailing"
          disabled={!trade.can.editLevels}
          invalid={check ? !check.targetOk : false}
          note={targetHint.text}
          noteTone={targetHint.className}
          value={current.targetText}
          onChange={(event) => {
            onEdit({ ...current, targetText: event.target.value })
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && dirty && check.stopOk && check.targetOk) onSave()
          }}
        />
      </Columns>
      {canStopToEntry(instrument, trade) && !dirty && (
        <Button disabled={saving} onClick={onStopToEntry}>
          Move stop to entry
        </Button>
      )}
      {!trade.can.editLevels && <p className="muted">This strategy sets its own stop and target.</p>}
      <Columns>
        {edit && dirty ? (
          <>
            <Button onClick={onCancelEdit}>Cancel</Button>
            <Button kind="primary" disabled={!check.stopOk || !check.targetOk || saving} onClick={onSave}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </>
        ) : (
          <>
            <Button
              disabled={trade.qty <= 1 || !trade.can.closePart}
              title={trade.qty <= 1 ? 'Only 1 unit is open' : undefined}
              onClick={onClosePart}
            >
              Close part
            </Button>
            <Button kind="danger" disabled={!trade.can.close} onClick={onClose}>
              Close trade
            </Button>
          </>
        )}
      </Columns>
      <div className="trade-history">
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
