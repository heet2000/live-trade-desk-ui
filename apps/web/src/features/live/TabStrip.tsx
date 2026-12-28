import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

import type { LiveInstrument } from '@desk/live-stream'
import { Icon } from '@desk/ui-kit'
import { inr, price, tone, total, trades } from './tradeNumbers'
import { ALL, fit } from './tabs'

const Curves = () => (
  <>
    <svg className="tab-corner left-corner" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M10 0V10H0A10 10 0 0 0 10 0Z" />
    </svg>
    <svg className="tab-corner right-corner" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M0 0V10H10A10 10 0 0 1 0 0Z" />
    </svg>
  </>
)

interface Props {
  byId: Map<string, LiveInstrument>
  tabs: string[]
  hiddenWithTrades: number
  active: string
  allTotal: number
  stale: boolean
  fresh: Set<string>
  onSelect: (id: string) => void
  onHide: (id: string) => void
  onMove: (id: string, step: -1 | 1) => void
  onMenu: (id: string, element: Element, offset: number) => void
  onPlus: (element: Element) => void
  onMore: (ids: string[], element: Element) => void
}

/** Chrome-style tabs, one per instrument, after the pinned "All live" tab. */
export function TabStrip(props: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(1300)
  const [drag, setDrag] = useState<{ id: string; offset: number } | null>(null)
  const dragRef = useRef<{ id: string; x: number; width: number; moving: boolean } | null>(null)
  const suppressClick = useRef(0)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    setWidth(element.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      setWidth(element.clientWidth)
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [])

  const phone = width < 700
  const room = width - 26 - 172 - 44
  const layout = phone
    ? { visible: props.tabs, overflow: [], width: 190, activeWidth: 190 }
    : fit(props.tabs, props.active, room)
  const tight = !phone && layout.width < 180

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
      requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-k="${id}"]`)?.focus())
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
    if (event.button !== 0 || event.pointerType === 'touch' || (event.target as Element).closest('.x')) return
    dragRef.current = { id, x: event.clientX, width: event.currentTarget.offsetWidth, moving: false }
  }

  const click = (id: string) => {
    if (performance.now() - suppressClick.current < 120) return
    props.onSelect(id)
  }

  const overflowTotal = layout.overflow.reduce((sum, instrumentId) => {
    const instrument = props.byId.get(instrumentId)
    return sum + (instrument ? total(instrument) : 0)
  }, 0)

  return (
    <div className="live-strip" ref={ref} role="tablist" aria-label="Open trades by instrument">
      <div
        className="live-tab pinned"
        role="tab"
        data-k={ALL}
        aria-selected={props.active === ALL}
        tabIndex={props.active === ALL ? 0 : -1}
        style={{ width: 172 }}
        onClick={() => {
          click(ALL)
        }}
        onKeyDown={(event) => {
          onKey(event, ALL)
        }}
      >
        <Icon name="pin" size={14} />
        <span className="tab-name">All live</span>
        <span className={`number tab-total ${props.stale ? 'dimmed' : tone(props.allTotal)}`}>
          {inr(props.allTotal)}
        </span>
        <i className="separator" />
        <Curves />
      </div>
      {layout.visible.map((instrumentId) => {
        const instrument = props.byId.get(instrumentId)
        if (!instrument) return null
        const openPnl = total(instrument)
        const selected = props.active === instrumentId
        const dragging = drag?.id === instrumentId
        return (
          <div
            key={instrumentId}
            className={`live-tab${tight ? ' tight' : ''}${props.fresh.has(instrumentId) ? ' fresh' : ''}${dragging ? ' drag' : ''}`}
            role="tab"
            data-k={instrumentId}
            aria-selected={selected}
            aria-label={`${instrument.name}, ${instrument.trades.length ? `${trades(instrument.trades.length)}, ${inr(openPnl)}` : price(instrument.last, instrument.priceDecimals)}`}
            tabIndex={selected ? 0 : -1}
            style={{
              width: selected ? layout.activeWidth : layout.width,
              ...(dragging ? { transform: `translate(${String(drag.offset)}px,-3px)` } : {}),
            }}
            onClick={() => {
              click(instrumentId)
            }}
            onAuxClick={(event) => {
              if (event.button === 1) {
                event.preventDefault()
                props.onHide(instrumentId)
              }
            }}
            onContextMenu={(event) => {
              event.preventDefault()
              props.onMenu(
                instrumentId,
                event.currentTarget,
                event.clientX - event.currentTarget.getBoundingClientRect().left,
              )
            }}
            onPointerDown={(event) => {
              onDown(event, instrumentId)
            }}
            onKeyDown={(event) => {
              onKey(event, instrumentId)
            }}
          >
            <span className="tab-name">{instrument.name}</span>
            {instrument.trades.length > 0 ? (
              <>
                <span className="trade-count number">{instrument.trades.length}</span>
                <span className={`number tab-total ${props.stale ? 'dimmed' : tone(openPnl)}`}>
                  {inr(openPnl)}
                </span>
              </>
            ) : (
              <span className="number tab-total dimmed">
                {price(instrument.last, instrument.priceDecimals)}
              </span>
            )}
            <button
              type="button"
              className="tab-close"
              tabIndex={-1}
              aria-label={`Hide ${instrument.name} tab`}
              title="Hide tab. Trades keep running."
              onClick={(event) => {
                event.stopPropagation()
                props.onHide(instrumentId)
              }}
            >
              <Icon name="x" size={12} />
            </button>
            <i className="separator" />
            <Curves />
          </div>
        )
      })}
      {layout.overflow.length > 0 && (
        <button
          type="button"
          className="live-more"
          aria-haspopup="menu"
          onClick={(event) => {
            props.onMore(layout.overflow, event.currentTarget)
          }}
        >
          {layout.overflow.length} more{' '}
          <span className={`number ${tone(overflowTotal)}`}>{inr(overflowTotal)}</span>
          <Icon name="down" size={14} />
        </button>
      )}
      <button
        type="button"
        className="live-plus"
        aria-label="Open a tab"
        title="Open a tab"
        aria-haspopup="menu"
        onClick={(event) => {
          props.onPlus(event.currentTarget)
        }}
      >
        <Icon name="plus" />
        {props.hiddenWithTrades > 0 && <b className="number">{props.hiddenWithTrades}</b>}
      </button>
    </div>
  )
}
