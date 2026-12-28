import { useState } from 'react'

import type { LiveInstrument } from '@desk/live-stream'
import { Chip, Dialog, Icon, SearchField, Segmented } from '@desk/ui-kit'
import { inr, tone, total, trades } from './tradeNumbers'

const EVERY = 'All'

/** Finds an instrument and gives it a tab. `tradedBy`: the strategy that trades it. */
export function OpenTabDialog({
  instruments,
  tradedBy,
  onOpen,
  onCancel,
}: {
  instruments: LiveInstrument[]
  tradedBy: Map<string, string>
  onOpen: (instrumentId: string) => void
  onCancel: () => void
}) {
  const [text, setText] = useState('')
  const [exchange, setExchange] = useState(EVERY)
  const exchanges = [EVERY, ...new Set(instruments.map((instrument) => instrument.exchange))]
  const search = text.trim().toLowerCase()
  const found = instruments
    .filter(
      (instrument) =>
        instrument.name.toLowerCase().includes(search) &&
        (exchange === EVERY || instrument.exchange === exchange),
    )
    // what trades comes first: a hidden tab with open trades, then what a strategy trades
    .sort(
      (first, second) =>
        second.trades.length - first.trades.length ||
        Number(tradedBy.has(second.instrumentId)) - Number(tradedBy.has(first.instrumentId)),
    )
  return (
    <Dialog title="Open a tab" wide focusField closeButton onCancel={onCancel}>
      <SearchField label="Find an instrument" value={text} onChange={setText} />
      <Segmented
        label="Exchange"
        value={exchange}
        options={exchanges.map((name) => ({ value: name, label: name }))}
        onChange={setExchange}
      />
      {found.length ? (
        <ul className="instrument-list">
          {found.map((instrument) => {
            const strategy = tradedBy.get(instrument.instrumentId)
            return (
              <li key={instrument.instrumentId}>
                <button
                  type="button"
                  data-traded={strategy !== undefined || undefined}
                  onClick={() => {
                    onOpen(instrument.instrumentId)
                  }}
                >
                  <b>{instrument.name}</b>
                  {instrument.trades.length > 0 ? (
                    <span className={`number ${tone(total(instrument))}`}>
                      {trades(instrument.trades.length)}, {inr(total(instrument))}
                    </span>
                  ) : (
                    strategy && <Chip tone="warn">Traded by {strategy}</Chip>
                  )}
                  <span className="mono dimmed">{instrument.exchange}</span>
                  <Icon name="plus" />
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="muted">
          {instruments.length ? 'No instrument matches that.' : 'Every instrument has a tab already.'}
        </p>
      )}
    </Dialog>
  )
}
