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
            {title && <h2 className="section-title">{title}</h2>}
            {subtitle && <span className="muted">{subtitle}</span>}
          </div>
          {actions && <div className="row">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  )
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
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="segmented">
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => {
            onChange(option.value)
          }}
        >
          {option.label}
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
  onChange: (value: boolean) => void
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
}: {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="row" style={{ justifyContent: 'space-between' }}>
      <div className="stack" style={{ gap: 4 }}>
        <h1 className="page-title">{title}</h1>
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
