import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'

import { IconDownload } from '@desk/ui-kit'
import { ErrorBanner, Kpi, Loading, PageHeader, Panel, Segmented, Side } from '@desk/ui-kit'
import { useJournal, type JournalTrade } from '../shared/queries'
import { api, downloadFile } from '@desk/api-client'
import {
  dateTime,
  duration,
  EXIT_LABEL,
  money,
  num,
  pct,
  price,
  rMult,
  signClass,
  TAG_LABEL,
  TZ_LABEL,
} from '@desk/ui-kit/format'
import { useUi } from '../lib/ui'

type Period = '7d' | '30d' | 'ytd' | 'all'
type Filter = 'all' | 'long' | 'short' | 'win' | 'loss' | 'A-TOKYO' | 'A-NY' | 'B-TREND'

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'long', label: 'Long' },
  { value: 'short', label: 'Short' },
  { value: 'win', label: 'Winners' },
  { value: 'loss', label: 'Losers' },
  { value: 'A-TOKYO', label: 'A · Tokyo' },
  { value: 'A-NY', label: 'A · NY' },
  { value: 'B-TREND', label: 'B · Trend' },
]

function queryOf(period: Period, filter: Filter): string {
  const q = new URLSearchParams({ period })
  if (filter === 'long') q.set('side', '1')
  if (filter === 'short') q.set('side', '-1')
  if (filter === 'win' || filter === 'loss') q.set('result', filter)
  if (filter.includes('-')) q.set('tag', filter)
  return q.toString()
}

function Detail({ t }: { t: JournalTrade }) {
  const tz = useUi((s) => s.tz)
  const qc = useQueryClient()
  const [note, setNote] = useState(t.note ?? '')
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  const save = async () => {
    setState('saving')
    try {
      await api(`/api/journal/trades/${String(t.id)}/note`, { method: 'PUT', json: { body: note } })
      await qc.invalidateQueries({ queryKey: ['journal'] })
      setState('saved')
    } catch {
      setState('error')
    }
  }

  const rows: [string, string][] = [
    ['Opened', dateTime(t.entry_time, tz)],
    ['Closed', dateTime(t.exit_time, tz)],
    ['Size', `${num(t.size_oz, 2)} oz`],
    ['Entry', price(t.entry_price)],
    ['Exit', price(t.exit_price)],
    ['Stop', price(t.stop_initial)],
    ['Held', duration(t.held_minutes)],
    ['Module', TAG_LABEL[t.tag] ?? t.tag],
  ]
  return (
    <Panel title="Trade detail">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <Side side={t.side} />
        <span className={`num ${signClass(t.pnl)}`} style={{ fontSize: 20, fontWeight: 600 }}>
          {money(t.pnl, true)}
        </span>
      </div>
      <span className="muted">
        <span className={`num ${signClass(t.r_multiple)}`}>{rMult(t.r_multiple)}</span> ·{' '}
        {EXIT_LABEL[t.exit_reason] ?? t.exit_reason}
      </span>
      <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 16px', margin: 0 }}>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <dt className="muted">{k}</dt>
            <dd className="num" style={{ margin: 0, textAlign: 'right' }}>
              {v}
            </dd>
          </div>
        ))}
      </dl>
      <div className="stack" style={{ gap: 4 }}>
        <span className="muted">Signal</span>
        <span>{t.signal || '–'}</span>
      </div>
      <div className="field">
        <label className="lbl" htmlFor="note">
          Notes
        </label>
        <textarea
          id="note"
          className="input"
          rows={5}
          style={{ height: 'auto', paddingTop: 8, resize: 'vertical' }}
          value={note}
          onChange={(e) => {
            setNote(e.target.value)
            setState('idle')
          }}
        />
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="muted" role="status">
          {state === 'saving'
            ? 'Saving…'
            : state === 'saved'
              ? 'Saved'
              : state === 'error'
                ? 'Could not save'
                : ''}
        </span>
        <button type="button" className="btn2" disabled={state === 'saving'} onClick={() => void save()}>
          Save note
        </button>
      </div>
    </Panel>
  )
}

export function JournalPage() {
  const tz = useUi((s) => s.tz)
  const [period, setPeriod] = useState<Period>('30d')
  const [filter, setFilter] = useState<Filter>('all')
  const [selected, setSelected] = useState<number | null>(null)
  const query = useMemo(() => queryOf(period, filter), [period, filter])
  const journal = useJournal(query)
  const items = journal.data?.items ?? []
  const current = items.find((t) => t.id === selected) ?? items[0]
  const stats = journal.data?.stats

  return (
    <>
      <PageHeader
        title="Trade journal"
        subtitle="Paper trades · Gold A+B"
        actions={
          <button
            type="button"
            className="btn2"
            onClick={() => void downloadFile(`/api/journal/trades.csv?${query}`, `journal-${period}.csv`)}
          >
            <IconDownload />
            Export CSV
          </button>
        }
      />
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <Segmented label="Filter" options={FILTERS} value={filter} onChange={setFilter} />
        <div className="field" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <label className="lbl" htmlFor="period">
            Period
          </label>
          <select
            id="period"
            className="input"
            style={{ width: 160 }}
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value as Period)
            }}
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="ytd">This year</option>
            <option value="all">All</option>
          </select>
        </div>
      </div>
      <section aria-label="Journal summary" className="grid-kpi">
        <Kpi label="Trades" value={num(stats?.trades, 0)} />
        <Kpi label="Win rate" value={pct(stats?.win_rate_pct, 1)} />
        <Kpi label="Net" value={money(stats?.net_pnl, true)} tone={signClass(stats?.net_pnl)} />
        <Kpi label="Average R" value={rMult(stats?.avg_r)} tone={signClass(stats?.avg_r)} />
      </section>
      <ErrorBanner error={journal.error} />
      <div className="two-col">
        <Panel title="Trades" label="Paper trades">
          {journal.isPending ? (
            <Loading />
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    {[
                      `Opened (${TZ_LABEL[tz]})`,
                      'Module',
                      'Side',
                      'Entry',
                      'Exit',
                      'R',
                      'PnL',
                      'Exit reason',
                    ].map((c) => (
                      <th key={c} scope="col">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.length ? (
                    items.map((t) => (
                      <tr
                        key={t.id}
                        tabIndex={0}
                        aria-selected={t.id === current?.id}
                        onClick={() => {
                          setSelected(t.id)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') setSelected(t.id)
                        }}
                        style={{
                          cursor: 'pointer',
                          background: t.id === current?.id ? 'var(--panel-2)' : undefined,
                        }}
                      >
                        <td className="num">{dateTime(t.entry_time, tz)}</td>
                        <td>{TAG_LABEL[t.tag] ?? t.tag}</td>
                        <td>
                          <Side side={t.side} />
                        </td>
                        <td className="num">{price(t.entry_price)}</td>
                        <td className="num">{price(t.exit_price)}</td>
                        <td className={`num ${signClass(t.r_multiple)}`}>{rMult(t.r_multiple)}</td>
                        <td className={`num ${signClass(t.pnl)}`}>{money(t.pnl, true)}</td>
                        <td>
                          {EXIT_LABEL[t.exit_reason] ?? t.exit_reason}
                          {t.note ? ' · 📝' : ''}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} className="muted">
                        No paper trades in this period yet. The engine replays history; trades appear as they
                        close.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        {current ? (
          <Detail key={current.id} t={current} />
        ) : (
          <Panel title="Trade detail">
            <span className="muted">Select a trade.</span>
          </Panel>
        )}
      </div>
    </>
  )
}
