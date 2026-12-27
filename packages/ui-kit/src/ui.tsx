import type { ReactNode } from 'react'

import { errorMessage } from '@desk/api-client'

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className = '',
  label,
}: {
  title?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  label?: string
}) {
  return (
    <section
      className={`panel ${className}`}
      aria-label={label ?? (typeof title === 'string' ? title : undefined)}
    >
      {(title ?? actions) && (
        <div className="panel-head">
          <div className="stack" style={{ gap: 2 }}>
            {title && <h2 className="h2">{title}</h2>}
            {subtitle && <span className="muted">{subtitle}</span>}
          </div>
          {actions && <div className="row">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

export function Kpi({
  label,
  value,
  note,
  tone,
}: {
  label: string
  value: ReactNode
  note?: ReactNode
  tone?: string
}) {
  return (
    <div className="panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span className="muted">{label}</span>
      <span className={`num ${tone ?? ''}`} style={{ fontSize: 22, fontWeight: 600 }}>
        {value}
      </span>
      {note && <span className="muted">{note}</span>}
    </div>
  )
}

export function Side({ side }: { side: number }) {
  return side > 0 ? <span className="buy">LONG</span> : <span className="sell">SHORT</span>
}

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="seg">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => {
            onChange(o.value)
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Switch({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description?: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', padding: '10px 0' }}>
      <div className="stack" style={{ gap: 2 }}>
        <span style={{ fontWeight: 500 }}>{label}</span>
        {description && <span className="muted">{description}</span>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className="switch"
        onClick={() => {
          onChange(!checked)
        }}
      />
    </div>
  )
}

export function NumberField({
  label,
  value,
  onChange,
  unit,
  step = 'any',
  min,
  max,
  hint,
  id,
}: {
  label: string
  value: number | string
  onChange: (v: string) => void
  unit?: string
  step?: number | 'any'
  min?: number | null
  max?: number | null
  hint?: string
  id: string
}) {
  return (
    <div className="field">
      <label className="lbl" htmlFor={id}>
        {label}
      </label>
      <div className="input-group">
        <input
          id={id}
          className="input num"
          type="number"
          inputMode="decimal"
          value={value}
          step={step}
          min={min ?? undefined}
          max={max ?? undefined}
          onChange={(e) => {
            onChange(e.target.value)
          }}
        />
        {unit && <span className="unit">{unit}</span>}
      </div>
      {hint && <span className="muted">{hint}</span>}
    </div>
  )
}

export function UsageBar({
  label,
  used,
  limit,
  text,
}: {
  label: string
  used: number
  limit: number
  text: string
}) {
  const frac = limit > 0 ? Math.min(1, Math.max(0, used / limit)) : 0
  const color = frac >= 0.9 ? 'var(--neg)' : frac >= 0.6 ? 'var(--warn)' : 'var(--accent)'
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="muted">{label}</span>
        <span className="num" style={{ fontSize: 12 }}>
          {text}
        </span>
      </div>
      <div
        className="bar"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(frac * 100)}
      >
        <span style={{ width: `${String(frac * 100)}%`, background: color }} />
      </div>
    </div>
  )
}

export function ErrorBanner({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <div className="error" role="alert">
      {errorMessage(error)}
    </div>
  )
}

export function Loading({ height = 120 }: { height?: number }) {
  return <div className="skeleton" style={{ height }} aria-label="Loading" />
}

export function PageHeader({
  title,
  subtitle,
  actions,
  level = 1,
}: {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
  /** 2 inside a page that already has its h1 (the strategy pages' sub-tabs). */
  level?: 1 | 2
}) {
  const H = level === 1 ? 'h1' : 'h2'
  return (
    <header className="row" style={{ justifyContent: 'space-between' }}>
      <div className="stack" style={{ gap: 4 }}>
        <H className="h1">{title}</H>
        {subtitle && (
          <span className="muted" style={{ fontSize: 13 }}>
            {subtitle}
          </span>
        )}
      </div>
      {actions && <div className="row">{actions}</div>}
    </header>
  )
}
