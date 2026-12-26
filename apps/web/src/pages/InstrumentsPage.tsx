import { useState } from 'react'

import { ErrorBanner, Loading, PageHeader, Panel } from '@desk/ui-kit'
import {
  useCostEstimate,
  useInstrument,
  useInstruments,
  useQuality,
  type Instrument,
} from '../shared/instruments'

const COST_LABEL: Record<string, string> = {
  brokerage: 'Brokerage',
  stt_ctt: 'STT / CTT',
  exchange: 'Exchange charges',
  gst: 'GST',
  stamp: 'Stamp duty',
  sebi: 'SEBI fee',
  total: 'Total',
}

function money(v: number, currency: string): string {
  const fmt = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  })
  return fmt.format(v)
}

function Kv({ k, v, tone }: { k: string; v: React.ReactNode; tone?: string }) {
  return (
    <div
      className="row"
      style={{ justifyContent: 'space-between', borderBottom: '1px solid var(--border)', padding: '6px 0' }}
    >
      <span className="muted">{k}</span>
      <span className="num" style={tone ? { color: tone } : undefined}>
        {v}
      </span>
    </div>
  )
}

function QualityPanel({ inst }: { inst: Instrument }) {
  const q = useQuality(inst.instrumentId, inst.hasData)
  if (!inst.hasData) {
    return (
      <Panel title={`Data checks · ${inst.instrumentId}`}>
        <p className="muted">
          No candles stored for this instrument yet. Import them with
          <code> python -m app.scripts.import_bars --symbol {inst.dataSymbol ?? inst.symbol} --file …</code>
        </p>
      </Panel>
    )
  }
  return (
    <Panel title={`Data checks · ${inst.instrumentId} · last day`}>
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <ErrorBanner error={q.error} />
      ) : (
        <div className="stack" style={{ gap: 0 }}>
          <Kv k="Missing bars" v={q.data.missing} tone={q.data.missing ? 'var(--warn)' : 'var(--pos)'} />
          <Kv k="Price spikes" v={q.data.spikes} tone={q.data.spikes ? 'var(--warn)' : 'var(--pos)'} />
          <Kv
            k="Stale feed (minutes)"
            v={q.data.stale_minutes ?? 'market closed'}
            tone={q.data.stale_minutes ? 'var(--warn)' : undefined}
          />
          <Kv
            k="Duplicate bars"
            v={q.data.duplicates}
            tone={q.data.duplicates ? 'var(--warn)' : 'var(--pos)'}
          />
          <Kv
            k="Bars outside session"
            v={q.data.outside_session}
            tone={q.data.outside_session ? 'var(--warn)' : 'var(--pos)'}
          />
          <p className="muted" style={{ marginTop: 8 }}>
            A gap pauses signals for that instrument until it is refilled.
          </p>
        </div>
      )}
    </Panel>
  )
}

function CalendarPanel({ id }: { id: string }) {
  const d = useInstrument(id)
  if (d.isPending) return <Loading />
  if (d.isError) return <ErrorBanner error={d.error} />
  const c = d.data.calendar
  return (
    <Panel title="Calendar and rollover">
      <div className="stack" style={{ gap: 0 }}>
        <Kv k="Calendar" v={`${c.calendarId} · ${c.timezone}`} />
        <Kv
          k="Sessions"
          v={
            c.sessions.map((s) => `${String(s.start)}-${String(s.end)}`).join(', ') +
            (c.altEndUsStd ? ` (until ${c.altEndUsStd} in US winter)` : '')
          }
        />
        <Kv k="Holidays loaded" v={c.holidaysLoaded} tone={c.holidaysLoaded ? undefined : 'var(--warn)'} />
        <Kv k="Next holiday in the list" v={c.nextHoliday ?? 'none loaded'} />
        <Kv
          k="Roll rule"
          v={d.data.rollDays ? `${String(d.data.rollDays)} trading days before expiry` : 'no roll'}
        />
        {d.data.rolls.map((r) => (
          <Kv key={r.contract} k={`Next roll · ${r.contract}`} v={r.rollOn} />
        ))}
      </div>
      <p className="muted" style={{ marginTop: 8 }}>
        Backtests use a back-adjusted series for signals and real contract prices for fills and P&amp;L.
      </p>
      {d.data.notes && <p className="muted">{d.data.notes}</p>}
    </Panel>
  )
}

function CostCalculator({ inst }: { inst: Instrument }) {
  const est = useCostEstimate()
  const [entry, setEntry] = useState('')
  const [exit, setExit] = useState('')
  const [lots, setLots] = useState('1')
  const run = () => {
    est.mutate({
      segment: inst.segment as never,
      side: 1,
      entry: Number(entry),
      exit: exit ? Number(exit) : null,
      qty: Number(lots),
      multiplier: inst.multiplier,
      on: new Date().toISOString().slice(0, 10),
      broker: 'zerodha',
    })
  }
  const rt = est.data?.roundTrip ?? est.data?.entry
  return (
    <Panel
      title="Cost per trade"
      subtitle={`${inst.segment} · ${inst.quoteUnit} · ${String(inst.multiplier)} per point per lot`}
    >
      <div className="lc-grid">
        <div className="field">
          <label className="lbl" htmlFor="cost-entry">
            Entry price
          </label>
          <input
            id="cost-entry"
            className="input"
            inputMode="decimal"
            placeholder="e.g. 3750"
            value={entry}
            onChange={(e) => {
              setEntry(e.target.value)
            }}
          />
        </div>
        <div className="field">
          <label className="lbl" htmlFor="cost-exit">
            Exit price
          </label>
          <input
            id="cost-exit"
            className="input"
            inputMode="decimal"
            placeholder="optional"
            value={exit}
            onChange={(e) => {
              setExit(e.target.value)
            }}
          />
        </div>
        <div className="field">
          <label className="lbl" htmlFor="cost-lots">
            Lots
          </label>
          <input
            id="cost-lots"
            className="input"
            inputMode="decimal"
            placeholder="1"
            value={lots}
            onChange={(e) => {
              setLots(e.target.value)
            }}
          />
        </div>
        <button type="button" className="btn2" disabled={!entry || est.isPending} onClick={run}>
          Estimate
        </button>
      </div>
      <ErrorBanner error={est.error} />
      {rt && (
        <div className="stack" style={{ gap: 0, marginTop: 8 }}>
          {Object.entries(rt).map(([k, v]) => (
            <Kv key={k} k={COST_LABEL[k] ?? k} v={money(v, inst.currency)} />
          ))}
        </div>
      )}
    </Panel>
  )
}

export function InstrumentsPage() {
  const list = useInstruments()
  const [selected, setSelected] = useState<string | null>(null)
  const rows = list.data ?? []
  const current = rows.find((i) => i.instrumentId === (selected ?? rows[0]?.instrumentId))
  return (
    <div className="stack" style={{ gap: 16 }}>
      <PageHeader
        title="Instruments"
        subtitle="Strategies refer to instrument IDs only · values from the exchanges' contract files"
      />
      <ErrorBanner error={list.error} />
      {list.isPending ? (
        <Loading />
      ) : (
        <Panel title="Instrument master">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  {['Instrument ID', 'Exchange', 'Segment', 'Lot', 'Tick', 'Expiry', 'Data'].map((c) => (
                    <th key={c} scope="col">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => (
                  <tr
                    key={i.instrumentId}
                    className="selectable"
                    aria-selected={current?.instrumentId === i.instrumentId}
                    onClick={() => {
                      setSelected(i.instrumentId)
                    }}
                  >
                    <td>
                      <strong className="num">{i.instrumentId}</strong>
                      <div className="muted">{i.name}</div>
                    </td>
                    <td>{i.exchange}</td>
                    <td>{i.segment}</td>
                    <td className="num">{i.lotSize}</td>
                    <td className="num">{i.tickSize}</td>
                    <td className="num">{i.expiry ?? (i.contractType === 'continuous' ? 'rolling' : '—')}</td>
                    <td>
                      <span
                        className="chip"
                        style={{
                          color: i.isProxy ? 'var(--warn)' : i.hasData ? 'var(--pos)' : 'var(--muted)',
                        }}
                      >
                        {i.isProxy ? 'PROXY' : i.hasData ? 'DATA OK' : 'NO DATA'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {current && (
        <div className="two-col">
          <QualityPanel inst={current} />
          <CalendarPanel id={current.instrumentId} />
        </div>
      )}
      {current && <CostCalculator inst={current} />}
    </div>
  )
}
