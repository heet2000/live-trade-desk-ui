import { Checkbox, Dialog, DialogButtons, DialogRow, ErrorBanner, TextField } from '@desk/ui-kit'
import { useState } from 'react'

import type { LiveInstrument, LiveTrade } from '@desk/live-stream'
import {
  clampQty,
  groups,
  inr,
  partRange,
  pnlAt,
  price,
  qty,
  total,
  tone,
  tradeName,
  trades,
} from './tradeNumbers'

/** Close one trade, or part of it (stepper), at the market price. The numbers follow the live price. */
export function CloseTradeDialog({
  instrument,
  trade,
  part,
  busy,
  onCancel,
  onConfirm,
}: {
  instrument: LiveInstrument
  trade: LiveTrade
  part: boolean
  busy: boolean
  onCancel: () => void
  onConfirm: (qty: number | null) => void
}) {
  const range = partRange(trade.qty)
  const [chosen, setChosen] = useState(() => Math.floor(trade.qty / 2))
  // the open quantity can shrink while the dialog is open: what is shown and sent stays in range
  const quantity = range ? clampQty(chosen, range) : 0
  const closing = part ? quantity : trade.qty
  const booked = pnlAt(instrument, trade, instrument.last, closing)
  const title = part ? 'Close part of this trade' : 'Close this trade?'
  return (
    <Dialog
      title={title}
      text={
        <>
          {tradeName(instrument, trade)}. This {trade.side === 'buy' ? 'sells' : 'buys back'}{' '}
          {qty(instrument, closing)} of {instrument.name} at the market price.
        </>
      }
      onCancel={onCancel}
    >
      {part && !range && (
        <p role="status">
          Only {qty(instrument, trade.qty)} is open now, so only the whole trade can be closed.
        </p>
      )}
      {part && range && (
        <div className="dialog-row stepper-row">
          <span>Close now</span>
          <span className="live-step">
            <button
              type="button"
              aria-label="Less"
              onClick={() => {
                setChosen(clampQty(quantity - 1, range))
              }}
            >
              −
            </button>
            <span className="number" aria-live="polite">
              {qty(instrument, quantity)}
            </span>
            <button
              type="button"
              aria-label="More"
              onClick={() => {
                setChosen(clampQty(quantity + 1, range))
              }}
            >
              +
            </button>
          </span>
        </div>
      )}
      <div>
        <DialogRow label="Live price" value={price(instrument.last, instrument.priceDecimals)} />
        <DialogRow
          label={part ? 'Stays open' : 'Trades left open'}
          value={part ? qty(instrument, trade.qty - quantity) : String(instrument.trades.length - 1)}
        />
        <DialogRow label="You book about" value={inr(booked)} tone={tone(booked)} last />
      </div>
      <DialogButtons
        action={part ? `Close ${qty(instrument, quantity)}` : 'Close trade'}
        disabled={part && !range}
        busy={busy}
        onCancel={onCancel}
        onConfirm={() => {
          onConfirm(part ? quantity : null)
        }}
      />
    </Dialog>
  )
}

const names = (list: string[]) =>
  list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1] ?? ''}` : (list[0] ?? '')

/** Close every trade of one tab; other tabs are not touched. Can pause those strategies for today. */
export function CloseAllDialog({
  instrument,
  busy,
  onCancel,
  onConfirm,
}: {
  instrument: LiveInstrument
  busy: boolean
  onCancel: () => void
  onConfirm: (pause: boolean) => void
}) {
  const [pause, setPause] = useState(false)
  const tradeCount = instrument.trades.length
  const tradeGroups = groups(instrument.trades)
  const title =
    tradeCount > 1
      ? `Close all ${String(tradeCount)} ${instrument.name} trades?`
      : `Close the ${instrument.name} trade?`
  const sum = total(instrument)
  return (
    <Dialog
      title={title}
      text={
        <>
          {tradeCount > 1 ? `All ${String(tradeCount)} go` : 'It goes'} out as market orders
          {tradeCount > 1 ? ' together' : ''}. Trades in your other tabs are not touched.
        </>
      }
      onCancel={onCancel}
    >
      <div>
        {tradeGroups.map(([strategyName, list]) => {
          const groupTotal = total(instrument, list)
          return (
            <DialogRow
              key={strategyName}
              label={`${strategyName}, ${trades(list.length)}`}
              value={inr(groupTotal)}
              tone={tone(groupTotal)}
            />
          )
        })}
        <DialogRow label="You book about" value={inr(sum)} tone={tone(sum)} last />
      </div>
      <Checkbox checked={pause} onChange={setPause}>
        Also pause {names(tradeGroups.map(([strategyName]) => strategyName))} for today
      </Checkbox>
      <DialogButtons
        action={`Close ${trades(tradeCount)}`}
        busy={busy}
        onCancel={onCancel}
        onConfirm={() => {
          onConfirm(pause)
        }}
      />
    </Dialog>
  )
}

/** Kill switch: closes every trade in every tab and pauses every strategy for today. Type STOP. */
export function StopEverythingDialog({
  count,
  booked,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  count: number
  booked: number
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}) {
  const [text, setText] = useState('')
  const ok = text.trim() === 'STOP'
  return (
    <Dialog
      title="Stop everything?"
      text={<>Closes all {trades(count)} in every tab at market price and pauses every strategy for today.</>}
      onCancel={onCancel}
      focusField
    >
      <div>
        <DialogRow label="You book about" value={inr(booked)} tone={tone(booked)} last />
      </div>
      <TextField
        label="Type STOP to confirm"
        autoComplete="off"
        autoCapitalize="characters"
        value={text}
        onChange={(event) => {
          setText(event.target.value)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && ok && !busy) onConfirm()
        }}
      />
      <ErrorBanner error={error} />
      <DialogButtons
        action="Stop everything"
        disabled={!ok}
        busy={busy}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    </Dialog>
  )
}
