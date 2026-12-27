import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

import type { LiveInstrument } from '@desk/live-stream'
import { Ico } from '@desk/ui-kit'
import { inr, price, tone, total, trades } from './model'
import { ALL, fit } from './tabs'

const Curves = () => (
  <>
    <svg className="cv a" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M10 0V10H0A10 10 0 0 0 10 0Z" />
    </svg>
    <svg className="cv b" viewBox="0 0 10 10" aria-hidden="true">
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
  onMove: (id: string, by: -1 | 1) => void
  onMenu: (id: string, el: Element, dx: number) => void
  onPlus: (el: Element) => void
  onMore: (ids: string[], el: Element) => void
}

/** Chrome-style tabs, one per instrument, after the pinned "All live" tab. */
export function TabStrip(p: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(1300)
  const [drag, setDrag] = useState<{ id: string; dx: number } | null>(null)
  const dragRef = useRef<{ id: string; x: number; w: number; on: boolean } | null>(null)
  const suppressClick = useRef(0)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      setWidth(el.clientWidth)
    })
    ro.observe(el)
    return () => {
      ro.disconnect()
    }
  }, [])

  const phone = width < 700
  const room = width - 26 - 172 - 44
  const f = phone
    ? { visible: p.tabs, overflow: [], width: 190, activeWidth: 190 }
    : fit(p.tabs, p.active, room)
  const tight = !phone && f.width < 180

  // Move a dragged tab past its neighbours once the pointer crosses half a tab.
  useEffect(() => {
    const onMove = (e: globalThis.PointerEvent) => {
      const d = dragRef.current
      if (!d) return
      let dx = e.clientX - d.x
      if (!d.on && Math.abs(dx) < 6) return
      d.on = true
      while (Math.abs(dx) > d.w / 2) {
        const i = p.tabs.indexOf(d.id)
        const s = dx > 0 ? 1 : -1
        if (i + s < 0 || i + s >= p.tabs.length) break
        p.onMove(d.id, s)
        d.x += s * d.w
        dx = e.clientX - d.x
      }
      setDrag({ id: d.id, dx })
    }
    const onUp = () => {
      if (dragRef.current?.on) suppressClick.current = performance.now()
      dragRef.current = null
      setDrag(null)
    }
    addEventListener('pointermove', onMove)
    addEventListener('pointerup', onUp)
    return () => {
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerup', onUp)
    }
  }, [p])

  const onKey = (e: KeyboardEvent<HTMLDivElement>, id: string) => {
    const all = [...(ref.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])]
    const i = all.indexOf(e.currentTarget)
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      p.onSelect(id)
    } else if (id !== ALL && e.altKey && by) {
      e.preventDefault()
      p.onMove(id, by)
      requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-k="${id}"]`)?.focus())
    } else if (id !== ALL && e.altKey && e.code === 'KeyW') {
      e.preventDefault()
      p.onHide(id)
    } else if (id !== ALL && ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu')) {
      e.preventDefault()
      p.onMenu(id, e.currentTarget, 20)
    } else if (by) {
      e.preventDefault()
      all[(i + by + all.length) % all.length]?.focus()
    }
  }

  const onDown = (e: PointerEvent<HTMLDivElement>, id: string) => {
    if (e.button !== 0 || e.pointerType === 'touch' || (e.target as Element).closest('.x')) return
    dragRef.current = { id, x: e.clientX, w: e.currentTarget.offsetWidth, on: false }
  }

  const click = (id: string) => {
    if (performance.now() - suppressClick.current < 120) return
    p.onSelect(id)
  }

  const overflowTotal = f.overflow.reduce((a, k) => {
    const i = p.byId.get(k)
    return a + (i ? total(i) : 0)
  }, 0)

  return (
    <div className="lv-strip" ref={ref} role="tablist" aria-label="Open trades by instrument">
      <div
        className="lv-tab pinned"
        role="tab"
        data-k={ALL}
        aria-selected={p.active === ALL}
        tabIndex={p.active === ALL ? 0 : -1}
        style={{ width: 172 }}
        onClick={() => {
          click(ALL)
        }}
        onKeyDown={(e) => {
          onKey(e, ALL)
        }}
      >
        <Ico name="pin" size={14} />
        <span className="nm">All live</span>
        <span className={`m tot ${p.stale ? 'mut' : tone(p.allTotal)}`}>{inr(p.allTotal)}</span>
        <i className="sep" />
        <Curves />
      </div>
      {f.visible.map((k) => {
        const inst = p.byId.get(k)
        if (!inst) return null
        const v = total(inst)
        const on = p.active === k
        const dragging = drag?.id === k
        return (
          <div
            key={k}
            className={`lv-tab${tight ? ' tight' : ''}${p.fresh.has(k) ? ' fresh' : ''}${dragging ? ' drag' : ''}`}
            role="tab"
            data-k={k}
            aria-selected={on}
            aria-label={`${inst.name}, ${inst.trades.length ? `${trades(inst.trades.length)}, ${inr(v)}` : price(inst.last, inst.priceDecimals)}`}
            tabIndex={on ? 0 : -1}
            style={{
              width: on ? f.activeWidth : f.width,
              ...(dragging ? { transform: `translate(${String(drag.dx)}px,-3px)` } : {}),
            }}
            onClick={() => {
              click(k)
            }}
            onAuxClick={(e) => {
              if (e.button === 1) {
                e.preventDefault()
                p.onHide(k)
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              p.onMenu(k, e.currentTarget, e.clientX - e.currentTarget.getBoundingClientRect().left)
            }}
            onPointerDown={(e) => {
              onDown(e, k)
            }}
            onKeyDown={(e) => {
              onKey(e, k)
            }}
          >
            <span className="nm">{inst.name}</span>
            {inst.trades.length > 0 ? (
              <>
                <span className="cnt m">{inst.trades.length}</span>
                <span className={`m tot ${p.stale ? 'mut' : tone(v)}`}>{inr(v)}</span>
              </>
            ) : (
              <span className="m tot mut">{price(inst.last, inst.priceDecimals)}</span>
            )}
            <button
              type="button"
              className="x"
              tabIndex={-1}
              aria-label={`Hide ${inst.name} tab`}
              title="Hide tab. Trades keep running."
              onClick={(e) => {
                e.stopPropagation()
                p.onHide(k)
              }}
            >
              <Ico name="x" size={12} />
            </button>
            <i className="sep" />
            <Curves />
          </div>
        )
      })}
      {f.overflow.length > 0 && (
        <button
          type="button"
          className="lv-more"
          aria-haspopup="menu"
          onClick={(e) => {
            p.onMore(f.overflow, e.currentTarget)
          }}
        >
          {f.overflow.length} more <span className={`m ${tone(overflowTotal)}`}>{inr(overflowTotal)}</span>
          <Ico name="down" size={14} />
        </button>
      )}
      <button
        type="button"
        className="lv-plus"
        aria-label="Open a tab"
        title="Open a tab"
        aria-haspopup="menu"
        onClick={(e) => {
          p.onPlus(e.currentTarget)
        }}
      >
        <Ico name="plus" />
        {p.hiddenWithTrades > 0 && <b className="m">{p.hiddenWithTrades}</b>}
      </button>
    </div>
  )
}
