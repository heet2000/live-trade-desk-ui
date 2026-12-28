import { useEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react'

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

export type DotTone = 'positive' | 'negative' | 'warn' | 'muted' | 'info'

/** A small dot of a state. Always beside the word of the state: colour alone says nothing. */
export function StatusDot({ tone }: { tone: DotTone }) {
  return <i className="status-dot" data-tone={tone} aria-hidden="true" />
}

/** A short word on a tint of its colour, for example a state. */
export function Chip({
  tone,
  dot = false,
  icon,
  children,
  ...rest
}: ComponentProps<'span'> & { tone?: DotTone; dot?: boolean; icon?: IconName }) {
  return (
    <span className="chip" data-tone={tone} {...rest}>
      {dot && tone && <StatusDot tone={tone} />}
      {icon && <Icon name={icon} size={13} />}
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

/** Numbers beside each other, each one under its name. On a card each, or `plain` inside a panel. */
export function Figures({ items, plain = false }: { items: Figure[]; plain?: boolean }) {
  return (
    <dl className={plain ? 'figures plain-figures' : 'figures'}>
      {items.map((item) => (
        <div key={item.label} className={plain ? undefined : 'panel'}>
          <dt>{item.label}</dt>
          <dd className={words('number', item.tone)}>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Something to know. `role="status"`: a screen reader reads it when it appears. */
export function Notice({
  tone,
  icon,
  action,
  children,
}: {
  tone?: DotTone
  /** Without one, a tone shows as a dot. */
  icon?: IconName
  /** A button that helps. */
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="notice" role="status" data-tone={tone}>
      {icon ? <Icon name={icon} size={18} /> : tone && <StatusDot tone={tone} />}
      <span className="notice-text">{children}</span>
      {action}
    </div>
  )
}

/** Facts under each other: the name left, the value right. `hint`: shown when the mouse rests on the line. */
export function FactList({
  items,
}: {
  items: { label: string; value: ReactNode; number?: boolean; hint?: string | undefined }[]
}) {
  return (
    <dl className="fact-list">
      {items.map((item) => (
        <div key={item.label} title={item.hint}>
          <dt>{item.label}</dt>
          <dd className={item.number ? 'number' : undefined}>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A bar, and its number behind it when it has no other place. `share`: how full it is, from 0 to 1. */
export function Meter({ share, tone, children }: { share: number; tone?: DotTone; children?: ReactNode }) {
  const percent = Math.min(100, Math.max(0, share * 100))
  return (
    <div className="meter" data-tone={tone}>
      <div className="bar" aria-hidden="true">
        <span style={{ width: `${percent.toFixed(1)}%` }} />
      </div>
      {children}
    </div>
  )
}

const HOLD_MS = 2_000

/** For something that must not happen by accident: it runs after the button was held for two seconds, with the mouse,
 * a finger, Space or Enter. */
export function HoldButton({
  disabled = false,
  onHeld,
  children,
}: {
  disabled?: boolean
  onHeld: () => void
  children: ReactNode
}) {
  const [holding, setHolding] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(
    () => () => {
      clearTimeout(timer.current)
    },
    [],
  )
  const release = () => {
    clearTimeout(timer.current)
    setHolding(false)
  }
  const hold = () => {
    clearTimeout(timer.current)
    setHolding(true)
    timer.current = setTimeout(() => {
      setHolding(false)
      onHeld()
    }, HOLD_MS)
  }
  return (
    <button
      type="button"
      className="hold-button"
      disabled={disabled}
      data-holding={holding || undefined}
      style={{ '--hold-time': `${String(HOLD_MS)}ms` } as CSSProperties}
      onPointerDown={(event) => {
        if (event.button === 0) hold()
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onContextMenu={(event) => {
        event.preventDefault() // a long press on a phone opens a menu
      }}
      onKeyDown={(event) => {
        if (event.key !== ' ' && event.key !== 'Enter') return
        event.preventDefault()
        if (!event.repeat) hold()
      }}
      onKeyUp={release}
      onBlur={release}
    >
      <span>{children}</span>
    </button>
  )
}

/** Nothing to show, and what to do about it: in place of the whole page. */
export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty-state">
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
