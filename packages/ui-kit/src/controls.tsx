import type { ComponentProps, CSSProperties, ReactNode } from 'react'

import { Icon, type IconName } from './icons'

/** The steps between things: --gap-tiny to --gap-huge in theme.css. */
export type Gap = 'tiny' | 'small' | 'medium' | 'large' | 'huge'

const words = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ')

const BUTTON_CLASS = {
  primary: 'button',
  secondary: 'button-secondary',
  danger: 'button-danger',
  /** Text only, for a small action beside something else. */
  quiet: 'button-quiet',
}
export type ButtonKind = keyof typeof BUTTON_CLASS

/** Every button with a text. A form's own button gets type="submit". */
export function Button({
  kind = 'secondary',
  type = 'button',
  className,
  ...rest
}: ComponentProps<'button'> & { kind?: ButtonKind }) {
  return <button type={type} className={words(BUTTON_CLASS[kind], className)} {...rest} />
}

/** A link that looks like a button: to a file or another site. */
export function ButtonLink({ kind = 'secondary', ...rest }: ComponentProps<'a'> & { kind?: ButtonKind }) {
  return <a className={BUTTON_CLASS[kind]} {...rest} />
}

/** A button that is only an icon: `label` is its name for a screen reader. */
export function IconButton({
  label,
  icon,
  size = 16,
  ...rest
}: Omit<ComponentProps<'button'>, 'children'> & { label: string; icon: IconName; size?: number }) {
  return (
    <button type="button" className="icon-button" aria-label={label} {...rest}>
      <Icon name={icon} size={size} />
    </button>
  )
}

interface LayoutProps {
  gap?: Gap
  className?: string
  children: ReactNode
}
const gapStyle = (gap: Gap): CSSProperties => ({ gap: `var(--gap-${gap})` })

/** Things under each other. */
export function Stack({ gap = 'large', className, children }: LayoutProps) {
  return (
    <div className={words('stack', className)} style={gapStyle(gap)}>
      {children}
    </div>
  )
}

/** Things beside each other; they go to the next line when there is no room. `spread`: to both edges. */
export function Row({
  gap = 'medium',
  spread = false,
  className,
  children,
}: LayoutProps & { spread?: boolean }) {
  return (
    <div className={words('row', spread && 'row-spread', className)} style={gapStyle(gap)}>
      {children}
    </div>
  )
}

/** Equal columns beside each other. */
export function Columns({ children }: { children: ReactNode }) {
  return <div className="equal-columns">{children}</div>
}

export type DotTone = 'positive' | 'negative' | 'warn' | 'muted'

/** A small dot of a state. Always beside the word of the state: colour alone says nothing. */
export function StatusDot({ tone }: { tone: DotTone }) {
  return <i className="status-dot" data-tone={tone} aria-hidden="true" />
}

/** A short word with a frame around it, for example a state. */
export function Chip({
  tone,
  dot = false,
  children,
  ...rest
}: ComponentProps<'span'> & { tone?: DotTone; dot?: boolean }) {
  return (
    <span className="chip" data-tone={tone} {...rest}>
      {dot && tone && <StatusDot tone={tone} />}
      {children}
    </span>
  )
}

/** Loads the next page of a long list. Not there when that was all. */
export function MoreButton({
  query,
}: {
  query: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown }
}) {
  if (!query.hasNextPage) return null
  return (
    <Button
      className="more-button"
      disabled={query.isFetchingNextPage}
      onClick={() => {
        query.fetchNextPage()
      }}
    >
      {query.isFetchingNextPage ? 'Loading…' : 'Show more'}
    </Button>
  )
}

export interface Figure {
  label: string
  value: string | number
  /** "positive" or "negative". */
  tone?: string
}

/** Numbers beside each other, each one under its name. */
export function Figures({ items }: { items: Figure[] }) {
  return (
    <dl className="figures">
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd className={words('number', item.tone)}>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Something to know. `role="status"`: a screen reader reads it when it appears. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="notice" role="status">
      {children}
    </div>
  )
}

/** Nothing to show, and what to do about it. `slim`: a line or two under something else, not the whole page. */
export function EmptyState({
  title,
  slim = false,
  children,
}: {
  title: string
  slim?: boolean
  children: ReactNode
}) {
  return (
    <div className={words('empty-state', slim && 'slim')}>
      <h2>{title}</h2>
      {children}
    </div>
  )
}

/** How much of `total` is done. */
export function ProgressBar({ label, done, total }: { label: string; done: number; total: number }) {
  const percent = total > 0 ? Math.min(100, Math.round((100 * done) / total)) : 0
  return (
    <div
      className="bar"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <span style={{ width: `${String(percent)}%` }} />
    </div>
  )
}

/** A table that scrolls sideways when the page is too narrow for it. The children are <thead> and <tbody>. */
export function DataTable({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="table-wrap">
      <table className="data" aria-label={label}>
        {children}
      </table>
    </div>
  )
}
