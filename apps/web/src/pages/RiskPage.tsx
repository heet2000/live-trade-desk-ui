import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { ErrorBanner, Loading, NumberField, PageHeader, Panel, Switch, UsageBar } from '@desk/ui-kit'
import { keys, useRisk, type RiskLimitsIn, type RiskOverview } from '../shared/queries'
import { api } from '@desk/api-client'
import { dateTime, pct } from '@desk/ui-kit/format'
import { useUi } from '../lib/ui'
import { KillSwitchDialog } from './KillSwitchDialog'

type NumKey =
  | 'max_risk_per_trade_pct'
  | 'daily_loss_limit_pct'
  | 'max_trades_per_day'
  | 'max_position_oz'
  | 'drawdown_halt_pct'
  | 'max_spread_usd'
  | 'max_open_positions'
type BoolKey = 'flatten_eod' | 'news_pause' | 'require_15m_trend' | 'breakeven_at_1r'

const NUMBERS: { key: NumKey; label: string; unit: string; hint?: string; step?: number }[] = [
  {
    key: 'max_risk_per_trade_pct',
    label: 'Risk cap per trade',
    unit: '%',
    hint: 'Of equity. The strategy risks 1% (A) and 2% (B)',
  },
  {
    key: 'daily_loss_limit_pct',
    label: 'Daily loss limit',
    unit: '%',
    hint: 'Of equity. No new trades for the gold day',
  },
  { key: 'max_trades_per_day', label: 'Max trades per day', unit: 'trades', step: 1 },
  { key: 'max_position_oz', label: 'Max position size', unit: 'oz' },
  {
    key: 'drawdown_halt_pct',
    label: 'Drawdown halt',
    unit: '%',
    hint: 'From peak. Pauses until you resume it',
  },
  { key: 'max_spread_usd', label: 'Max spread to trade', unit: 'USD' },
  { key: 'max_open_positions', label: 'Max open positions', unit: 'positions', step: 1 },
]
const TOGGLES: { key: BoolKey; label: string; description: string }[] = [
  {
    key: 'flatten_eod',
    label: 'Flatten at end of day',
    description: 'Close every position at 16:00 New York time',
  },
  {
    key: 'news_pause',
    label: 'Pause around high-impact news',
    description: 'Not active yet: the replay has no news calendar',
  },
  {
    key: 'require_15m_trend',
    label: 'Require 15-minute trend agreement',
    description: 'Skip signals against the 15-minute EMA 9/15 trend',
  },
  {
    key: 'breakeven_at_1r',
    label: 'Breakeven at 1R',
    description: 'Move the stop to entry once price reaches 1R',
  },
]

export function RiskPage() {
  const risk = useRisk()
  if (!risk.data) return risk.isError ? <ErrorBanner error={risk.error} /> : <Loading height={400} />
  // Re-mount the form when the saved limits change (save, reset), not on every 5-second usage refresh.
  return <RiskForm key={risk.data.limits.updated_at} risk={risk.data} />
}

function RiskForm({ risk: data }: { risk: RiskOverview }) {
  const qc = useQueryClient()
  const tz = useUi((s) => s.tz)
  const [form, setForm] = useState<Record<string, string | boolean>>(() =>
    Object.fromEntries(
      Object.entries(data.limits).map(([k, v]) => [k, typeof v === 'boolean' ? v : String(v ?? '')]),
    ),
  )
  const [error, setError] = useState<unknown>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [kill, setKill] = useState(false)
  const { usage, events } = data

  const body = (): RiskLimitsIn => ({
    max_risk_per_trade_pct: Number(form.max_risk_per_trade_pct),
    daily_loss_limit_pct: Number(form.daily_loss_limit_pct),
    max_trades_per_day: Number(form.max_trades_per_day),
    max_position_oz: Number(form.max_position_oz),
    drawdown_halt_pct: Number(form.drawdown_halt_pct),
    max_spread_usd: Number(form.max_spread_usd),
    max_open_positions: Number(form.max_open_positions),
    flatten_eod: Boolean(form.flatten_eod),
    news_pause: Boolean(form.news_pause),
    require_15m_trend: Boolean(form.require_15m_trend),
    breakeven_at_1r: Boolean(form.breakeven_at_1r),
  })

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    setError(null)
    setSaved(null)
    try {
      await fn()
      await qc.invalidateQueries({ queryKey: keys.risk })
      setSaved(msg)
    } catch (err) {
      setError(err)
    }
  }

  const paused = data.account_status !== 'running'
  return (
    <>
      <PageHeader
        title="Risk limits"
        subtitle="Enforced by the Python core on every order · changes apply from the next candle"
        actions={
          <>
            <button
              type="button"
              className="btn2"
              onClick={() =>
                void act(() => api('/api/risk/limits/reset', { method: 'POST' }), 'Defaults restored.')
              }
            >
              Reset to defaults
            </button>
            <button
              type="button"
              className="btn"
              onClick={() =>
                void act(() => api('/api/risk/limits', { method: 'PUT', json: body() }), 'Limits saved.')
              }
            >
              Save limits
            </button>
          </>
        }
      />
      <ErrorBanner error={error} />
      {saved && (
        <div className="notice" role="status">
          {saved}
        </div>
      )}
      {paused && (
        <div className="error row" style={{ justifyContent: 'space-between' }} role="status">
          <span>
            Strategy {data.account_status}
            {data.paused_reason ? `: ${data.paused_reason}` : ''}
          </span>
          <button
            type="button"
            className="btn2"
            onClick={() =>
              void act(
                () => api('/api/paper/engine', { method: 'POST', json: { command: 'resume' } }),
                'Resumed.',
              )
            }
          >
            Resume trading
          </button>
        </div>
      )}
      <div className="two-col">
        <div className="stack" style={{ minWidth: 0 }}>
          <Panel title="Position and loss limits">
            <div
              className="form-grid"
              style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', alignItems: 'start' }}
            >
              {NUMBERS.map((n) => (
                <NumberField
                  key={n.key}
                  id={`risk-${n.key}`}
                  label={n.label}
                  unit={n.unit}
                  hint={n.hint}
                  step={n.step ?? 'any'}
                  value={String(form[n.key])}
                  onChange={(v) => {
                    setForm((f) => ({ ...f, [n.key]: v }))
                  }}
                />
              ))}
            </div>
          </Panel>
          <Panel title="Session rules">
            {TOGGLES.map((t) => (
              <Switch
                key={t.key}
                label={t.label}
                description={t.description}
                checked={Boolean(form[t.key])}
                onChange={(v) => {
                  setForm((f) => ({ ...f, [t.key]: v }))
                }}
              />
            ))}
          </Panel>
        </div>
        <div className="stack" style={{ minWidth: 0 }}>
          <Panel title="Today's usage">
            <div className="stack">
              <UsageBar
                label="Daily loss used"
                used={usage.daily_loss_used_pct}
                limit={data.limits.daily_loss_limit_pct}
                text={`${pct(usage.daily_loss_used_pct, 1)} of ${pct(data.limits.daily_loss_limit_pct, 1)}`}
              />
              <UsageBar
                label="Trades today"
                used={usage.trades_today}
                limit={data.limits.max_trades_per_day}
                text={`${String(usage.trades_today)} of ${String(data.limits.max_trades_per_day)}`}
              />
              <UsageBar
                label="Drawdown from peak"
                used={Math.abs(usage.drawdown_pct)}
                limit={data.limits.drawdown_halt_pct}
                text={`${pct(Math.abs(usage.drawdown_pct), 1)} of ${pct(data.limits.drawdown_halt_pct, 1)}`}
              />
              <UsageBar
                label="Open positions"
                used={usage.open_positions}
                limit={data.limits.max_open_positions}
                text={`${String(usage.open_positions)} of ${String(data.limits.max_open_positions)} · ${pct(usage.open_risk_pct, 2)} at risk`}
              />
            </div>
          </Panel>
          <Panel title="Recent limit events">
            <div className="stack" style={{ gap: 0 }}>
              {events.length ? (
                events.slice(0, 12).map((e) => (
                  <div
                    key={e.id}
                    className="stack"
                    style={{ gap: 2, padding: '8px 0', borderBottom: '1px solid var(--border-soft)' }}
                  >
                    <span className="muted num">
                      {dateTime(e.ts, tz)} · {e.rule}
                    </span>
                    <span className={e.severity === 'critical' ? 'neg' : ''}>{e.message}</span>
                  </div>
                ))
              ) : (
                <span className="muted">No limit events yet.</span>
              )}
            </div>
            <button
              type="button"
              className="btn-danger"
              onClick={() => {
                setKill(true)
              }}
            >
              Open kill switch
            </button>
          </Panel>
        </div>
      </div>
      <KillSwitchDialog
        open={kill}
        onClose={() => {
          setKill(false)
        }}
      />
    </>
  )
}
