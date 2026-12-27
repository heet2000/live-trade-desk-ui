import { useEffect, useRef, type ReactNode } from 'react'

import type { MenuAt } from './menuPlace'

/**
 * A popup menu: focus moves into it, Up and Down move between items, Esc or a click outside closes it
 * and focus goes back where it was.
 */
export function Menu({
  at,
  label,
  wide = false,
  onClose,
  children,
}: {
  at: MenuAt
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
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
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
      className={`lv-menu${wide ? ' op' : ''}`}
      role="menu"
      aria-label={label}
      style={{ left: at.x, top: at.y }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
          return
        }
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
        e.preventDefault()
        const items = [...(ref.current?.querySelectorAll<HTMLElement>('input, button') ?? [])]
        const i = items.indexOf(document.activeElement as HTMLElement)
        const next = items[(i + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length]
        next?.focus()
      }}
    >
      {children}
    </div>
  )
}
