import { useId, useState } from 'react'

import { Panel, Segmented } from '@desk/ui-kit'
import { shortDay } from '../../shared/days'
import type { PnlDay } from '../../shared/strategyPnl'
import { inr, tone } from '../../shared/trading'
import { useScreenSize } from '../../shared/useScreenSize'
import { curve, daysOf, labelPlaces, scaleOf, type Period } from './curvePoints'

const PERIODS: { value: Period; label: string; short: string | null }[] = [
  { value: '1', label: '1 month', short: '1M' },
  { value: '3', label: '3 months', short: '3M' },
  { value: '12', label: '1 year', short: null }, // no room on a phone: "All" is there
  { value: 'all', label: 'All', short: 'All' },
]
/** The drawing has its own size; the page stretches it. */
const WIDTH = 1000
const HEIGHT = 100

/** How the closed trades add up, day after day. */
export function ReturnCurve({ days, today }: { days: PnlDay[]; today: string }) {
  const phone = useScreenSize() === 'phone'
  const [period, setPeriod] = useState<Period>('1')
  const [pointed, setPointed] = useState<number | null>(null)
  const shadeId = useId()
  const first = { day: '', sum: 0 }
  const results = curve(daysOf(days, period, today))
  const points = [first, ...results]
  const scale = scaleOf(points.map((point) => point.sum))
  const [low = 0] = scale
  const high = scale.at(-1) ?? 1
  const left = (index: number) => (index / Math.max(1, points.length - 1)) * 100
  const top = (sum: number) => ((high - sum) / (high - low)) * 100
  const path = points
    .map((point, index) => `${((left(index) * WIDTH) / 100).toFixed(1)} ${top(point.sum).toFixed(2)}`)
    .join('L')
  const last = results.at(-1)
  const lastTone = last ? tone(last.sum) : ''
  const curveTone = lastTone === 'positive' || lastTone === 'negative' ? lastTone : 'muted'
  const shown = pointed === null ? undefined : points[pointed]
  const marked = pointed ?? points.length - 1
  return (
    <Panel
      title="Return curve"
      className="return-curve"
      actions={
        <Segmented
          label="Period"
          value={period}
          options={PERIODS.filter((option) => !phone || option.short).map((option) => ({
            value: option.value,
            label: phone ? (option.short ?? option.label) : option.label,
          }))}
          onChange={(value) => {
            setPeriod(value)
            setPointed(null)
          }}
        />
      }
    >
      {last ? (
        <div
          className="curve-stage"
          role="img"
          aria-label={`${inr(last.sum)} from ${shortDay(results[0]?.day ?? last.day)} to ${shortDay(last.day)}`}
          data-tone={curveTone}
        >
          <div
            className="curve-plot"
            onPointerMove={(event) => {
              const box = event.currentTarget.getBoundingClientRect()
              const share = (event.clientX - box.left) / box.width
              const index = Math.round(share * (points.length - 1))
              setPointed(Math.min(points.length - 1, Math.max(1, index)))
            }}
            onPointerLeave={() => {
              setPointed(null)
            }}
          >
            {scale.map((amount) => (
              <div
                key={amount}
                className="curve-line"
                data-zero={amount === 0 || undefined}
                style={{ top: `${String(top(amount))}%` }}
              >
                <span className="number">{inr(amount, false).replace('₹', amount < 0 ? '−₹' : '₹')}</span>
              </div>
            ))}
            <svg viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`} preserveAspectRatio="none">
              <linearGradient id={shadeId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--tone)" stopOpacity="0.38" />
                <stop offset="1" stopColor="var(--tone)" stopOpacity="0" />
              </linearGradient>
              <path
                d={`M0 ${top(0).toFixed(2)}L${path}L${String(WIDTH)} ${top(0).toFixed(2)}Z`}
                fill={`url(#${shadeId})`}
              />
              <path
                d={`M${path}`}
                fill="none"
                stroke="var(--tone)"
                strokeWidth="2"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <i
              className="curve-mark"
              style={{
                left: `${String(left(marked))}%`,
                top: `${String(top(points[marked]?.sum ?? 0))}%`,
              }}
            />
            {shown && (
              <span
                className="curve-value"
                style={{ left: `clamp(60px, ${String(left(marked))}%, 100% - 60px)` }}
              >
                {shortDay(shown.day)} <b className={`number ${tone(shown.sum)}`}>{inr(shown.sum)}</b>
              </span>
            )}
          </div>
          <div className="curve-days">
            {labelPlaces(results.length, phone ? 3 : 6).map((index) => (
              <span key={index} className="number" style={{ left: `${String(left(index + 1))}%` }}>
                {shortDay(results[index]?.day ?? today)}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <p className="muted curve-empty">
          {days.length ? 'No trade closed in this time.' : 'The curve starts with the first closed trade.'}
        </p>
      )}
    </Panel>
  )
}
