import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

import type { LiveInstrument } from '@desk/live-stream'
import { IconButton } from '@desk/ui-kit'
import { inr, price, tone, total, trades } from './tradeNumbers'
import { ALL } from './tabs'

interface Props {
  byId: Map<string, LiveInstrument>
  tabs: string[]
  active: string
  allTotal: number
  stale: boolean
  fresh: Set<string>
  onSelect: (id: string) => void
  onHide: (id: string) => void
  onMove: (id: string, step: -1 | 1) => void
  onMenu: (id: string, element: Element, offset: number) => void
  onPlus: () => void
}

/** One tab per instrument, after the "All live" tab. The menu of a tab opens with a right click, or with a click on the
 * tab that is open already (a finger has no right click). */
export function TabStrip(props: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ id: string; offset: number } | null>(null)
  const dragRef = useRef<{ id: string; x: number; width: number; moving: boolean } | null>(null)
  const suppressClick = useRef(0)

  // the open tab is always in sight, also when there are many
  useEffect(() => {
    const open = ref.current?.querySelector('[aria-selected="true"]')
    open?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [props.active])

  // Move a dragged tab past its neighbours once the pointer crosses half a tab.
  useEffect(() => {
    const onMove = (event: globalThis.PointerEvent) => {
      const dragged = dragRef.current
      if (!dragged) return
      let offset = event.clientX - dragged.x
      if (!dragged.moving && Math.abs(offset) < 6) return
      dragged.moving = true
      while (Math.abs(offset) > dragged.width / 2) {
        const index = props.tabs.indexOf(dragged.id)
        const direction = offset > 0 ? 1 : -1
        if (index + direction < 0 || index + direction >= props.tabs.length) break
        props.onMove(dragged.id, direction)
        dragged.x += direction * dragged.width
        offset = event.clientX - dragged.x
      }
      setDrag({ id: dragged.id, offset })
    }
    const onUp = () => {
      if (dragRef.current?.moving) suppressClick.current = performance.now()
      dragRef.current = null
      setDrag(null)
    }
    addEventListener('pointermove', onMove)
    addEventListener('pointerup', onUp)
    return () => {
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerup', onUp)
    }
  }, [props])

  const onKey = (event: KeyboardEvent<HTMLDivElement>, id: string) => {
    const all = [...(ref.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])]
    const index = all.indexOf(event.currentTarget)
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      props.onSelect(id)
    } else if (id !== ALL && event.altKey && step) {
      event.preventDefault()
      props.onMove(id, step)
      requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-tab="${id}"]`)?.focus())
    } else if (id !== ALL && event.altKey && event.code === 'KeyW') {
      event.preventDefault()
      props.onHide(id)
    } else if (id !== ALL && ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu')) {
      event.preventDefault()
      props.onMenu(id, event.currentTarget, 20)
    } else if (step) {
      event.preventDefault()
      all[(index + step + all.length) % all.length]?.focus()
    }
  }

  const onDown = (event: PointerEvent<HTMLDivElement>, id: string) => {
    if (event.button !== 0 || event.pointerType === 'touch') return
    dragRef.current = { id, x: event.clientX, width: event.currentTarget.offsetWidth, moving: false }
  }

  const justDragged = () => performance.now() - suppressClick.current < 120
  const click = (id: string) => {
    if (justDragged()) return
    props.onSelect(id)
  }

  return (
    <div className="live-tabs">
      <div className="tab-list" ref={ref} role="tablist" aria-label="Open trades by instrument">
        <div
          className="live-tab"
          role="tab"
          data-tab={ALL}
          aria-selected={props.active === ALL}
          tabIndex={props.active === ALL ? 0 : -1}
          onClick={() => {
            click(ALL)
          }}
          onKeyDown={(event) => {
            onKey(event, ALL)
          }}
        >
          <span>All live</span>
          <span className={`number ${props.stale ? 'dimmed' : tone(props.allTotal)}`}>
            {inr(props.allTotal)}
          </span>
        </div>
        {props.tabs.map((instrumentId) => {
          const instrument = props.byId.get(instrumentId)
          if (!instrument) return null
          const openPnl = total(instrument)
          const selected = props.active === instrumentId
          const dragging = drag?.id === instrumentId
          const shownPrice = price(instrument.last, instrument.priceDecimals)
          return (
            <div
              key={instrumentId}
              className={`live-tab${props.fresh.has(instrumentId) ? ' fresh' : ''}${dragging ? ' dragging' : ''}`}
              role="tab"
              data-tab={instrumentId}
              aria-selected={selected}
              aria-label={`${instrument.name}, ${instrument.trades.length ? `${trades(instrument.trades.length)}, ${inr(openPnl)}` : shownPrice}`}
              tabIndex={selected ? 0 : -1}
              style={dragging ? { transform: `translateX(${String(drag.offset)}px)` } : undefined}
              onClick={(event) => {
                if (selected && !justDragged()) props.onMenu(instrumentId, event.currentTarget, 0)
                else click(instrumentId)
              }}
              onAuxClick={(event) => {
                if (event.button !== 1) return
                event.preventDefault()
                props.onHide(instrumentId)
              }}
              onContextMenu={(event) => {
                event.preventDefault()
                const left = event.currentTarget.getBoundingClientRect().left
                props.onMenu(instrumentId, event.currentTarget, event.clientX - left)
              }}
              onPointerDown={(event) => {
                onDown(event, instrumentId)
              }}
              onKeyDown={(event) => {
                onKey(event, instrumentId)
              }}
            >
              <span>{instrument.name}</span>
              {instrument.trades.length > 0 ? (
                <span className={`number ${props.stale ? 'dimmed' : tone(openPnl)}`}>{inr(openPnl)}</span>
              ) : (
                <span className="number dimmed tab-price">{shownPrice}</span>
              )}
            </div>
          )
        })}
      </div>
      <IconButton label="Open a tab" title="Open a tab" icon="plus" size={18} onClick={props.onPlus} />
    </div>
  )
}
