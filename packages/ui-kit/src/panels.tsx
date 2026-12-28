import type { ReactNode } from 'react'

import { errorMessage } from '@desk/api-client'
import { Row, Stack } from './controls'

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
          <Stack gap="tiny">
            {title && <h2 className="section-title">{title}</h2>}
            {subtitle && <span className="muted">{subtitle}</span>}
          </Stack>
          {actions && <Row>{actions}</Row>}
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
  slim = false,
  onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  /** Low and without a frame, for a toolbar. */
  slim?: boolean
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className={`segmented${slim ? ' slim' : ''}`}>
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
    <div className="switch-row">
      <Stack gap="tiny">
        <span>{label}</span>
        {description && <span className="muted">{description}</span>}
      </Stack>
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

/** One grey shape of a page that loads, in the place of what comes. */
export function Skeleton({ width, height = 12 }: { width: number; height?: number }) {
  return <i className="skeleton" style={{ width, height }} aria-hidden="true" />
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
    <header className="page-header">
      <Stack gap="tiny">
        <h1 className="page-title">{title}</h1>
        {subtitle && <span className="muted">{subtitle}</span>}
      </Stack>
      {actions && <Row>{actions}</Row>}
    </header>
  )
}
