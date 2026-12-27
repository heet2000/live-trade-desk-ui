import { useEffect, useRef, type ReactNode } from 'react'

import type { MenuAt } from './menuPlace'

/**
 * A popup menu: focus moves into it, Up and Down move between items, Esc or a click outside closes it
 * and focus goes back where it was.
 */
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
      className={`live-menu${wide ? ' wide-menu' : ''}`}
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
