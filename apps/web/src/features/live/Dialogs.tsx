import { useEffect, useRef, useState, type ReactNode } from 'react'

import type { LiveInstrument, LiveTrade } from '@desk/live-stream'
import { clampQty, groups, inr, partRange, pnlAt, price, qty, total, tone, tradeName, trades } from './model'

/** A modal dialog, labelled by its child <h2 id="live-dialog-title">: focus starts on Cancel (or the first field), Tab stays inside, Esc or the scrim cancels. */
export function Dialog({
  onCancel,
  focusField = false,
  children,
}: {
  onCancel: () => void
  focusField?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    const element = ref.current
    const first = focusField
      ? element?.querySelector<HTMLElement>('input')
      : element?.querySelector<HTMLElement>('[data-cancel]')
    first?.focus()
    return () => {
      if (back?.isConnected) back.focus()
    }
  }, [focusField])
  return (
    <div
      className="live-scrim"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <div
        ref={ref}
        className="live-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="live-dialog-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            onCancel()
            return
          }
          if (event.key !== 'Tab') return
          const items = [
            ...(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input') ?? []),
          ]
          const index = items.indexOf(document.activeElement as HTMLElement)
          event.preventDefault()
          items[(index + (event.shiftKey ? -1 : 1) + items.length) % items.length]?.focus()
        }}
      >
        {children}
      </div>
    </div>
  )
}

const Row = ({
  label,
  value,
  className = '',
  last = false,
}: {
  label: string
  value: string
  className?: string
  last?: boolean
}) => (
  <div className={`live-dialog-row${last ? ' total-row' : ''}`}>
    <span>{label}</span>
    <span className={`number ${className}`}>{value}</span>
  </div>
)

function Buttons({
  ok,
  onCancel,
  onOk,
  disabled = false,
  busy = false,
}: {
  ok: string
  onCancel: () => void
  onOk: () => void
  disabled?: boolean
  busy?: boolean
}) {
  return (
    <div className="live-two-columns">
      <button type="button" className="button-secondary" data-cancel onClick={onCancel}>
        Cancel
      </button>
      <button type="button" className="button-danger" disabled={disabled || busy} onClick={onOk}>
        {busy ? 'Sending…' : ok}
      </button>
    </div>
  )
}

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
    <Dialog onCancel={onCancel}>
      <div>
        <h2 id="live-dialog-title">{title}</h2>
        <p>
          {tradeName(instrument, trade)}. This {trade.side === 'buy' ? 'sells' : 'buys back'}{' '}
          {qty(instrument, closing)} of {instrument.name} at the market price.
        </p>
      </div>
      {part && !range && (
        <p role="status">
          Only {qty(instrument, trade.qty)} is open now, so only the whole trade can be closed.
        </p>
      )}
      {part && range && (
        <div className="live-dialog-row" style={{ border: 0, height: 44 }}>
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
        <Row label="Live price" value={price(instrument.last, instrument.priceDecimals)} />
        <Row
          label={part ? 'Stays open' : 'Trades left open'}
          value={part ? qty(instrument, trade.qty - quantity) : String(instrument.trades.length - 1)}
        />
        <Row label="You book about" value={inr(booked)} className={tone(booked)} last />
      </div>
      <Buttons
        ok={part ? `Close ${qty(instrument, quantity)}` : 'Close trade'}
        disabled={part && !range}
        busy={busy}
        onCancel={onCancel}
        onOk={() => {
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
    <Dialog onCancel={onCancel}>
      <div>
        <h2 id="live-dialog-title">{title}</h2>
        <p>
          {tradeCount > 1 ? `All ${String(tradeCount)} go` : 'It goes'} out as market orders
          {tradeCount > 1 ? ' together' : ''}. Trades in your other tabs are not touched.
        </p>
      </div>
      <div>
        {tradeGroups.map(([strategyName, list]) => {
          const groupTotal = total(instrument, list)
          return (
            <Row
              key={strategyName}
              label={`${strategyName}, ${trades(list.length)}`}
              value={inr(groupTotal)}
              className={tone(groupTotal)}
            />
          )
        })}
        <Row label="You book about" value={inr(sum)} className={tone(sum)} last />
      </div>
      <label className="live-checkbox">
        <input
          type="checkbox"
          checked={pause}
          onChange={(event) => {
            setPause(event.target.checked)
          }}
        />
        Also pause {names(tradeGroups.map(([strategyName]) => strategyName))} for today
      </label>
      <Buttons
        ok={`Close ${trades(tradeCount)}`}
        busy={busy}
        onCancel={onCancel}
        onOk={() => {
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
    <Dialog onCancel={onCancel} focusField>
      <div>
        <h2 id="live-dialog-title">Stop everything?</h2>
        <p>Closes all {trades(count)} in every tab at market price and pauses every strategy for today.</p>
      </div>
      <div>
        <Row label="You book about" value={inr(booked)} className={tone(booked)} last />
      </div>
      <div className="live-field">
        <label htmlFor="live-kill">Type STOP to confirm</label>
        <input
          id="live-kill"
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
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <Buttons ok="Stop everything" disabled={!ok} busy={busy} onCancel={onCancel} onOk={onConfirm} />
    </Dialog>
  )
}
