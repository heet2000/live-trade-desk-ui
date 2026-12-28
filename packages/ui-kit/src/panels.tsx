import type { ReactNode } from 'react'

import { errorMessage, isMissingApi } from '@desk/api-client'
import { Notice, Row, Stack, type DotTone } from './controls'

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className = '',
  label,
  ...rest
}: {
  title?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  label?: string
  'data-tone'?: DotTone
}) {
  return (
    <section
      {...rest}
      className={`panel ${className}`}
      aria-label={label ?? (typeof title === 'string' ? title : undefined)}
    >
      {(title ?? actions) && (
        <Stack gap="tiny">
          <div className="panel-head">
            {title && <h2 className="section-title">{title}</h2>}
            {actions && <Row>{actions}</Row>}
          </div>
          {subtitle && <span className="muted">{subtitle}</span>}
        </Stack>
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
  /** `element`: the button that was pressed, for a menu under it. */
  onChange: (value: T, element: HTMLElement) => void
}) {
  return (
    <div role="group" aria-label={label} className="segmented">
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={option.value === value}
          onClick={(event) => {
            onChange(option.value, event.currentTarget)
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** The switch alone, for a place that has its own words: `label` is its name for a screen reader. */
export function SwitchButton({
  label,
  checked,
  disabled = false,
  onChange,
}: {
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      disabled={disabled}
      onClick={() => {
        onChange(!checked)
      }}
    />
  )
}

export function Switch({
  label,
  description,
  ...rest
}: {
  label: string
  description?: string
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className="switch-row">
      <Stack gap="tiny">
        <span>{label}</span>
        {description && <span className="muted">{description}</span>}
      </Stack>
      <SwitchButton label={label} {...rest} />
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

/** What went wrong while something loaded. A backend that is older than the app does not know the address. */
export function LoadError({ error, missing }: { error: unknown; missing: string }) {
  if (!isMissingApi(error)) return <ErrorBanner error={error} />
  return <Notice>{missing} a newer backend. Update the backend and restart it.</Notice>
}

export function Loading({ height = 120 }: { height?: number }) {
  return <div className="skeleton" style={{ height }} aria-label="Loading" />
}

/** One grey shape of a page that loads, in the place of what comes. */
export function Skeleton({ width, height = 12 }: { width: number; height?: number }) {
  return <i className="skeleton" style={{ width, height }} aria-hidden="true" />
}
