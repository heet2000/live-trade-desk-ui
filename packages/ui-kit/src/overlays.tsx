import { useEffect, useId, useRef, type ReactNode } from 'react'

import { Button } from './controls'
import type { MenuAt } from './menuPlace'

/** A modal dialog: focus starts on Cancel (or the first field), Tab stays inside, Esc or the scrim cancels, and focus
 * goes back where it was. */
export function Dialog({
  title,
  text,
  onCancel,
  focusField = false,
  children,
}: {
  title: string
  /** What happens, under the title. */
  text?: ReactNode
  onCancel: () => void
  focusField?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    const element = ref.current
    const first = focusField
      ? element?.querySelector<HTMLElement>('input')
      : element?.querySelector<HTMLElement>('[data-cancel]')
    first?.focus()
    return () => {
      if (back?.isConnected) back.focus()
    }
  }, [focusField])
  return (
    <div
      className="scrim"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <div
        ref={ref}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            onCancel()
            return
          }
          if (event.key !== 'Tab') return
          const items = [
            ...(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input') ?? []),
          ]
          const index = items.indexOf(document.activeElement as HTMLElement)
          event.preventDefault()
          items[(index + (event.shiftKey ? -1 : 1) + items.length) % items.length]?.focus()
        }}
      >
        <div>
          <h2 id={titleId}>{title}</h2>
          {text && <p>{text}</p>}
        </div>
        {children}
      </div>
    </div>
  )
}

/** One line of numbers in a dialog. `last`: the sum. */
export function DialogRow({
  label,
  value,
  tone = '',
  last = false,
}: {
  label: string
  value: string
  /** "positive" or "negative". */
  tone?: string
  last?: boolean
}) {
  return (
    <div className={`dialog-row${last ? ' total-row' : ''}`}>
      <span>{label}</span>
      <span className={`number ${tone}`}>{value}</span>
    </div>
  )
}

/** Cancel, and the one thing that the dialog does. */
export function DialogButtons({
  action,
  onCancel,
  onConfirm,
  disabled = false,
  busy = false,
}: {
  action: string
  onCancel: () => void
  onConfirm: () => void
  disabled?: boolean
  busy?: boolean
}) {
  return (
    <div className="equal-columns">
      <Button data-cancel onClick={onCancel}>
        Cancel
      </Button>
      <Button kind="danger" disabled={disabled || busy} onClick={onConfirm}>
        {busy ? 'Sending…' : action}
      </Button>
    </div>
  )
}

/** A popup menu: focus moves into it, Up and Down move between items, Esc or a click outside closes it and focus goes
 * back where it was. Its place comes from menuAt(). */
export function Menu({
  position,
  label,
  wide = false,
  onClose,
  children,
}: {
  position: MenuAt
  label: string
  wide?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    const first = ref.current?.querySelector<HTMLElement>('input, button')
    first?.focus()
    const onDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose()
    }
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      if (back?.isConnected) back.focus()
    }
  }, [onClose])
  return (
    <div
      ref={ref}
      className={`menu${wide ? ' wide-menu' : ''}`}
      role="menu"
      aria-label={label}
      style={{ left: position.x, top: position.y }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onClose()
          return
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
        event.preventDefault()
        const items = [...(ref.current?.querySelectorAll<HTMLElement>('input, button') ?? [])]
        const index = items.indexOf(document.activeElement as HTMLElement)
        const next = items[(index + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length]
        next?.focus()
      }}
    >
      {children}
    </div>
  )
}

/** One action of a menu. `shortcut`: its keys. `danger`: it closes trades. */
export function MenuItem({
  shortcut,
  danger = false,
  onClick,
  children,
}: {
  shortcut?: string
  danger?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button type="button" role="menuitem" className={danger ? 'negative' : undefined} onClick={onClick}>
      {children}
      {shortcut && <kbd>{shortcut}</kbd>}
    </button>
  )
}
