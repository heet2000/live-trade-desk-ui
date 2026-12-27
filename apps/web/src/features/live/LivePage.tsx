import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { errorMessage } from '@desk/api-client'
import { LIVE_CHANNEL, ticksChannel, useDesk } from '@desk/live-stream'
import type { DeskStatus, LiveInstrument, LiveSnapshot, LiveTrade } from '@desk/live-stream'
import { useUi } from '../../lib/ui'
import { DeskStreamContext, useChannels } from '../../shared/stream'
import { AllView } from './AllView'
import { Chart } from './Chart'
import { asInstrument, HOME_INSTRUMENT, useChartInstruments } from './chartApi'
import { CloseAllDialog, CloseTradeDialog } from './Dialogs'
import { diff, openCounts } from './events'
import { checkEdit, editFor, type Edit } from './edit'
import { InstrumentView } from './InstrumentView'
import { LiveTape } from './LivePrice'
import { closeInstrument, closeTrade, notBuilt, setLevels, useLiveSnapshot } from './live'
import { Menu } from './Menu'
import { menuAt, type MenuAt } from './menuPlace'
import {
  atTicks,
  canStopToEntry,
  EXIT_WORD,
  inr,
  price,
  pricesStopped,
  stoppedAt,
  qty,
  tone,
  total,
  tradeName,
  trades,
  type SortOrder,
} from './model'
import { Empty, LoadingShapes, StaleBanner } from './parts'
import { SidePanel } from './SidePanel'
import { TabStrip } from './TabStrip'
import { ALL, hide, move, reconcile, show, useTabs } from './tabs'
import { useToast } from './toastStore'
import './live.css'

type MenuState =
  | { type: 'tab'; id: string; at: MenuAt }
  | { type: 'row'; trade: LiveTrade; at: MenuAt }
  | { type: 'plus'; at: MenuAt }
  | { type: 'more'; ids: string[]; at: MenuAt }

type DialogState =
  { type: 'one' | 'part'; instrumentId: string; tradeKey: string } | { type: 'all'; instrumentId: string }

const SORTS: SortOrder[] = ['oldest', 'best', 'worst']

/** Live Trades: one Chrome-style tab per instrument with every open paper trade and its live P&L. */
export function LivePage() {
  return (
    <>
      <h1 className="sr-only">Live paper trades</h1>
      <LiveBody />
    </>
  )
}

function LiveBody() {
  useChannels([LIVE_CHANNEL])
  const query = useLiveSnapshot()
  const live = useDesk((s) => s.live)
  const liveAt = useDesk((s) => s.liveAt)
  const heardAt = useDesk((s) => s.heardAt)
  const status = useDesk((s) => s.status)
  const snap = live ?? query.data ?? null
  if (!snap) {
    if (query.isError && notBuilt(query.error)) {
      return (
        <div className="lv">
          <Empty title="Live Trades is not available yet">
            <p>
              This backend version has no Live Trades API. Update and restart the backend. Every other page
              works.
            </p>
          </Empty>
        </div>
      )
    }
    if (query.isError) {
      return (
        <div className="lv">
          <Empty title="Could not load live trades">
            <p>{errorMessage(query.error)}</p>
            <button type="button" className="btn2" onClick={() => void query.refetch()}>
              Try again
            </button>
          </Empty>
        </div>
      )
    }
    return (
      <div className="lv">
        <div className="lv-strip" />
        <LoadingShapes />
      </div>
    )
  }
  return <Desk snap={snap} liveAt={liveAt} heardAt={heardAt} status={status} />
}

/** The ticks of one instrument, while its tab is there. */
function TickChannel({ instrumentId }: { instrumentId: string }) {
  useChannels([ticksChannel(instrumentId)])
  return null
}

function useNow(ms: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now())
    }, ms)
    return () => {
      clearInterval(id)
    }
  }, [ms])
  return now
}

function Desk({
  snap,
  liveAt,
  heardAt,
  status,
}: {
  snap: LiveSnapshot
  liveAt: number
  heardAt: number
  status: DeskStatus
}) {
  const navigate = useNavigate()
  const tz = useUi((s) => s.tz)
  const stream = useContext(DeskStreamContext)
  const tell = useToast((s) => s.tell)
  const { tabs, hidden, active, set } = useTabs()
  const now = useNow(1_000)

  const [filter, setFilter] = useState<string | null>(null)
  const [sort, setSort] = useState<SortOrder>('oldest')
  const [selected, setSelected] = useState<string | null>(null)
  const [edit, setEdit] = useState<Edit | null>(null)
  const [saving, setSaving] = useState(false)
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [busy, setBusy] = useState(false)
  const [closing, setClosing] = useState<Set<string>>(new Set())
  const [progress, setProgress] = useState<{ instrumentId: string; keys: string[] } | null>(null)
  const [freshTabs, setFreshTabs] = useState<Set<string>>(new Set())
  const [freshRows, setFreshRows] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState('')

  // what is on screen: the snapshot at the price of the newest tick
  const ticks = useDesk((s) => s.ticks)
  const shown = useMemo(() => atTicks(snap, ticks), [snap, ticks])
  // and every other instrument that has a chart
  const charts = useChartInstruments()
  const byId = useMemo(
    () =>
      new Map([
        ...(charts.data ?? []).map((c) => [c.instrumentId, asInstrument(c, ticks[c.instrumentId])] as const),
        ...shown.instruments.map((i) => [i.instrumentId, i] as const),
      ]),
    [shown, charts.data, ticks],
  )
  // the one in the page without a trade: the engine's, also while the engine has no price yet
  const home = shown.instruments[0] ?? byId.get(HOME_INSTRUMENT)
  const chartIds = useRef<string[] | null>(null)
  useEffect(() => {
    chartIds.current = charts.data?.map((c) => c.instrumentId) ?? null // not known: no tab goes
  }, [charts.data])
  const stale = pricesStopped(snap.feed, status, heardAt, now)
  const staleSince = snap.feed.lastTickAt ? stoppedAt(snap.feed.lastTickAt, tz, new Date(now)) : null

  // Trades this page asked to close: read by the snapshot effect, which must not re-run when it changes.
  const closingRef = useRef(closing)
  useEffect(() => {
    closingRef.current = closing
  }, [closing])

  // ------------------------------------------------------------ react to each new snapshot
  const prevSnap = useRef<LiveSnapshot | null>(null)
  useEffect(() => {
    const prev = prevSnap.current
    prevSnap.current = snap
    const r = reconcile(
      useTabs.getState(),
      snap.instruments,
      prev ? openCounts(prev) : null,
      chartIds.current,
    )
    if (r.state !== useTabs.getState()) set(() => r.state)
    if (r.opened.length) {
      setFreshTabs((s) => new Set([...s, ...r.opened]))
      setTimeout(() => {
        setFreshTabs((s) => new Set([...s].filter((k) => !r.opened.includes(k))))
      }, 6_000)
    }
    const events = diff(prev, snap)
    const gone = new Set(events.filter((e) => e.kind === 'closed').map((e) => e.trade.tradeKey))
    if (gone.size) setClosing((s) => new Set([...s].filter((k) => !gone.has(k))))

    const added = events.filter((e) => e.kind === 'opened').map((e) => e.trade.tradeKey)
    if (added.length) {
      setFreshRows((s) => new Set([...s, ...added]))
      setTimeout(() => {
        setFreshRows((s) => new Set([...s].filter((k) => !added.includes(k))))
      }, 2_400)
    }

    // closed by the user (one or many) -> one toast; hit by a stop or target -> say which
    const closedByUser = events.filter(
      (e) => e.kind === 'closed' && (e.exit?.reason === 'manual' || closingRef.current.has(e.trade.tradeKey)),
    )
    if (closedByUser.length > 1) {
      const booked = closedByUser.reduce((a, e) => a + (e.kind === 'closed' ? (e.exit?.pnl ?? 0) : 0), 0)
      const inst = closedByUser[0]?.inst
      tell({
        icon: 'check',
        tone: 'pos',
        text: `Closed ${String(closedByUser.length)} ${inst?.name ?? ''} trades. Booked ${inr(booked)}.`,
      })
    }
    for (const e of events) {
      if (e.kind === 'opened' && e.firstInInstrument) {
        tell({
          icon: 'up',
          tone: 'mut',
          text: `${e.inst.name}: ${e.trade.strategyName} ${e.trade.side === 'buy' ? 'bought' : 'sold'} ${qty(e.inst, e.trade.qty)}.`,
          action: {
            label: 'Open tab',
            run: () => {
              set((s) => show(s, e.inst.instrumentId))
            },
          },
          ms: 7_000,
        })
      } else if (e.kind === 'failed') {
        tell({
          icon: 'warn',
          tone: 'neg',
          text: `${tradeName(e.inst, e.trade)} is still open. ${e.trade.statusMessage ?? 'The close order was rejected.'}`,
          action: {
            label: 'Try again',
            run: () => {
              set((s) => show(s, e.inst.instrumentId))
              setDialog({ type: 'one', instrumentId: e.inst.instrumentId, tradeKey: e.trade.tradeKey })
            },
          },
          ms: 0,
        })
        setClosing((s) => new Set([...s].filter((k) => k !== e.trade.tradeKey)))
      } else if (e.kind === 'closed' && closedByUser.length === 1 && closedByUser[0] === e) {
        tell({
          icon: 'check',
          tone: 'pos',
          text: `Closed ${tradeName(e.inst, e.trade)}. Booked ${inr(e.exit?.pnl ?? 0)}.`,
        })
      } else if (e.kind === 'closed' && !closedByUser.includes(e)) {
        const why = e.exit ? (EXIT_WORD[e.exit.reason] ?? 'Closed').toLowerCase() : 'closed'
        tell({
          icon: e.exit?.reason === 'target' ? 'check' : 'dn',
          tone: e.exit?.reason === 'target' ? 'pos' : 'mut',
          text: `${e.inst.name}: ${why} hit on ${tradeName(e.inst, e.trade)}. Booked ${inr(e.exit?.pnl ?? 0)}.`,
        })
      }
    }
    if (selected && gone.has(selected)) {
      setSelected(null)
      setEdit(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per snapshot
  }, [snap])

  // "Close all" progress ends when none of its trades is left
  const inst = active === ALL ? null : (byId.get(active) ?? null)
  const progressView =
    inst && progress?.instrumentId === inst.instrumentId
      ? (() => {
          const left = progress.keys.filter((k) => inst.trades.some((t) => t.tradeKey === k)).length
          return { sent: progress.keys.length, done: progress.keys.length - left }
        })()
      : null
  // adjusted while rendering, as React advises for state that follows other values
  if (progressView && progressView.done >= progressView.sent) setProgress(null)

  // a filter whose last trade closed goes back to All
  if (filter && inst && !inst.trades.some((t) => t.strategyName === filter)) setFilter(null)

  // Esc: an edit first, then the side panel (menus and dialogs handle their own Esc)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || menu || dialog) return
      if (edit) setEdit(null)
      else if (selected) {
        const k = selected
        setSelected(null)
        requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-k="${k}"]`)?.focus())
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [edit, selected, menu, dialog])

  // ------------------------------------------------------------ actions
  const select = (id: string) => {
    set((s) => show(s, id))
    setFilter(null)
    setSelected(null)
    setEdit(null)
    setMenu(null)
  }

  const hideTabs = useCallback(
    (ids: string[]) => {
      const before = useTabs.getState()
      const was = { tabs: before.tabs, hidden: before.hidden, active: before.active }
      set((s) => hide(s, ids))
      setSelected(null)
      setEdit(null)
      setMenu(null)
      const running = ids.reduce((a, k) => a + (byId.get(k)?.trades.length ?? 0), 0)
      const first = byId.get(ids[0] ?? '')
      tell({
        icon: 'eye',
        tone: 'mut',
        text:
          ids.length > 1
            ? `${String(ids.length)} tabs hidden. Their ${trades(running)} are still running.`
            : `${first?.name ?? ''} tab hidden.${running ? ` Its ${trades(running)} ${running > 1 ? 'are' : 'is'} still running.` : ''}`,
        action: {
          label: 'Undo',
          run: () => {
            set(() => was)
          },
        },
        ms: 8_000,
      })
    },
    [byId, set, tell],
  )

  const fail = (err: unknown, what: string) => {
    tell({
      icon: 'warn',
      tone: 'neg',
      text: notBuilt(err)
        ? `${what} is not available yet. This backend version has no Live Trades API. Update and restart the backend.`
        : `${what} failed. ${errorMessage(err)}`,
      ms: 0,
    })
  }

  const confirmClose = async (d: DialogState, extra: number | boolean | null) => {
    setBusy(true)
    try {
      if (d.type === 'all') {
        const i = byId.get(d.instrumentId)
        const keys = i?.trades.map((t) => t.tradeKey) ?? []
        await closeInstrument(d.instrumentId, extra === true)
        setClosing((s) => new Set([...s, ...keys]))
        if (keys.length > 1) setProgress({ instrumentId: d.instrumentId, keys })
      } else {
        await closeTrade(d.tradeKey, typeof extra === 'number' ? extra : null)
        if (d.type === 'one') setClosing((s) => new Set([...s, d.tradeKey]))
        else {
          const i = byId.get(d.instrumentId)
          const t = i?.trades.find((x) => x.tradeKey === d.tradeKey)
          if (i && t && typeof extra === 'number')
            tell({
              icon: 'check',
              tone: 'pos',
              text: `Closing ${qty(i, extra)}. ${qty(i, t.qty - extra)} stays open.`,
            })
        }
      }
      setDialog(null)
    } catch (err) {
      setDialog(null)
      fail(err, d.type === 'all' ? 'Close all' : 'Close')
    } finally {
      setBusy(false)
    }
  }

  const saveLevels = async (
    i: LiveInstrument,
    t: LiveTrade,
    stop: number,
    target: number | null,
    undo: boolean,
  ) => {
    const old = { stop: t.stop, target: t.target }
    setSaving(true)
    try {
      await setLevels(t.tradeKey, stop, target)
      setEdit(null)
      tell({
        icon: 'check',
        tone: 'pos',
        text:
          stop === t.entry && stop !== old.stop && target === old.target
            ? `Stop moved to entry, ${price(t.entry, i.priceDecimals)}.`
            : 'Saved. The new levels are live.',
        ...(undo
          ? {
              action: {
                label: 'Undo',
                run: () => {
                  setLevels(t.tradeKey, old.stop, old.target).catch((err: unknown) => {
                    fail(err, 'Undo')
                  })
                },
              },
              ms: 8_000,
            }
          : {}),
      })
    } catch (err) {
      fail(err, 'Saving the stop and target')
    } finally {
      setSaving(false)
    }
  }

  // ------------------------------------------------------------ view
  const banner = stale ? (
    <StaleBanner
      since={staleSince}
      reconnecting={status === 'reconnecting'}
      onReconnect={() => {
        stream?.close()
        stream?.connect()
        tell({ icon: 'check', tone: 'mut', text: 'Reconnecting to live prices…' })
      }}
    />
  ) : null

  const sel = inst && selected ? (inst.trades.find((t) => t.tradeKey === selected) ?? null) : null
  const tapeOf = (i: LiveInstrument | undefined) =>
    i ? <LiveTape inst={i} ticks={ticks[i.instrumentId]} tz={tz} now={now} /> : null
  const watched = new Set([
    ...(home ? [home.instrumentId] : []),
    ...tabs,
    ...shown.instruments.map((i) => i.instrumentId),
  ])
  const allTotal = shown.instruments.reduce((a, i) => a + total(i), 0)
  const hiddenWithTrades = hidden.filter((k) => (byId.get(k)?.trades.length ?? 0) > 0).length
  const dlgInst = dialog ? byId.get(dialog.instrumentId) : undefined
  const dlgTrade =
    dialog && dialog.type !== 'all' ? dlgInst?.trades.find((t) => t.tradeKey === dialog.tradeKey) : undefined

  return (
    <div className={`lv${stale ? ' stale' : ''}`}>
      {[...watched].map((k) => (
        <TickChannel key={k} instrumentId={k} />
      ))}
      <TabStrip
        byId={byId}
        tabs={tabs}
        hiddenWithTrades={hiddenWithTrades}
        active={active}
        allTotal={allTotal}
        stale={stale}
        fresh={freshTabs}
        onSelect={select}
        onHide={(id) => {
          hideTabs([id])
        }}
        onMove={(id, by) => {
          set((s) => move(s, id, by))
        }}
        onMenu={(id, el, dx) => {
          setMenu({ type: 'tab', id, at: menuAt(el, 260, 220, dx) })
        }}
        onPlus={(el) => {
          setQuery('')
          setMenu((m) => (m?.type === 'plus' ? null : { type: 'plus', at: menuAt(el, 324, 380) }))
        }}
        onMore={(ids, el) => {
          setMenu({ type: 'more', ids, at: menuAt(el) })
        }}
      />
      {active === ALL || !inst ? (
        <AllView
          snap={shown}
          order={tabs}
          hidden={new Set(hidden)}
          stale={stale}
          tz={tz}
          banner={banner}
          chart={home ? <Chart inst={home} tz={tz} /> : null}
          tape={tapeOf(shown.instruments.length > 1 ? undefined : home)}
          onShow={select}
          onStrategies={() => void navigate('/strategies')}
        />
      ) : (
        <InstrumentView
          inst={inst}
          stale={stale}
          tz={tz}
          filter={filter}
          sort={sort}
          selected={selected}
          edit={edit}
          closing={closing}
          progress={progressView}
          fresh={freshRows}
          banner={banner}
          chartOnly={
            inst.instrumentId !== HOME_INSTRUMENT &&
            !shown.instruments.some((i) => i.instrumentId === inst.instrumentId)
          }
          chart={<Chart inst={inst} tz={tz} />}
          tape={tapeOf(inst)}
          onFilter={setFilter}
          onSort={() => {
            setSort((s) => SORTS[(SORTS.indexOf(s) + 1) % SORTS.length] ?? 'oldest')
          }}
          onSelect={(k) => {
            setEdit(null)
            setSelected((s) => (s === k ? null : k))
          }}
          onClose={(t) => {
            setDialog({ type: 'one', instrumentId: inst.instrumentId, tradeKey: t.tradeKey })
          }}
          onRowMenu={(t, el) => {
            setMenu({ type: 'row', trade: t, at: menuAt(el, 260, 190, -232) })
          }}
          onCloseAll={() => {
            setDialog({ type: 'all', instrumentId: inst.instrumentId })
          }}
          onHide={() => {
            hideTabs([inst.instrumentId])
          }}
          onDragStop={(t, stop) => {
            const base = edit?.tradeKey === t.tradeKey ? edit : editFor(inst, t)
            setEdit({ ...base, stopText: price(stop, inst.priceDecimals) })
          }}
          onDragEnd={(t) => {
            setSelected(t.tradeKey)
          }}
          side={
            sel ? (
              <SidePanel
                inst={inst}
                trade={sel}
                edit={edit?.tradeKey === sel.tradeKey ? edit : null}
                saving={saving}
                tz={tz}
                tick={liveAt}
                onEdit={setEdit}
                onCancelEdit={() => {
                  setEdit(null)
                }}
                onSave={() => {
                  if (!edit) return
                  const c = checkEdit(inst, sel, edit)
                  if (c.stopOk && c.targetOk) void saveLevels(inst, sel, c.stop, c.target, true)
                }}
                onClosePart={() => {
                  setDialog({ type: 'part', instrumentId: inst.instrumentId, tradeKey: sel.tradeKey })
                }}
                onClose={() => {
                  setDialog({ type: 'one', instrumentId: inst.instrumentId, tradeKey: sel.tradeKey })
                }}
                onDismiss={() => {
                  const k = sel.tradeKey
                  setSelected(null)
                  setEdit(null)
                  requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-k="${k}"]`)?.focus())
                }}
              />
            ) : null
          }
        />
      )}

      {menu?.type === 'tab' && (
        <Menu
          at={menu.at}
          label="Tab"
          onClose={() => {
            setMenu(null)
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              set((s) => move(s, menu.id, -1))
              setMenu(null)
            }}
          >
            Move left<kbd>⌥ ←</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              set((s) => move(s, menu.id, 1))
              setMenu(null)
            }}
          >
            Move right<kbd>⌥ →</kbd>
          </button>
          <hr />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              hideTabs([menu.id])
            }}
          >
            Hide tab<kbd>⌥ W</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              hideTabs(tabs.filter((k) => k !== menu.id))
            }}
          >
            Hide other tabs
          </button>
          {(byId.get(menu.id)?.trades.length ?? 0) > 0 && (
            <>
              <hr />
              <button
                type="button"
                role="menuitem"
                className="neg"
                onClick={() => {
                  select(menu.id)
                  setDialog({ type: 'all', instrumentId: menu.id })
                }}
              >
                {(() => {
                  const n = byId.get(menu.id)?.trades.length ?? 0
                  return n > 1 ? `Close all ${String(n)} trades` : 'Close the trade'
                })()}
              </button>
            </>
          )}
        </Menu>
      )}
      {menu?.type === 'row' && inst && (
        <Menu
          at={menu.at}
          label="Trade"
          onClose={() => {
            setMenu(null)
          }}
        >
          {menu.trade.can.editLevels && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(null)
                setSelected(menu.trade.tradeKey)
                setEdit(editFor(inst, menu.trade))
              }}
            >
              Change stop or target
            </button>
          )}
          {canStopToEntry(inst, menu.trade) && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(null)
                void saveLevels(inst, menu.trade, menu.trade.entry, menu.trade.target, true)
              }}
            >
              Move stop to entry
            </button>
          )}
          {menu.trade.qty > 1 && menu.trade.can.closePart && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(null)
                setDialog({ type: 'part', instrumentId: inst.instrumentId, tradeKey: menu.trade.tradeKey })
              }}
            >
              Close part
            </button>
          )}
          {menu.trade.can.close && (
            <>
              <hr />
              <button
                type="button"
                role="menuitem"
                className="neg"
                onClick={() => {
                  setMenu(null)
                  setDialog({ type: 'one', instrumentId: inst.instrumentId, tradeKey: menu.trade.tradeKey })
                }}
              >
                Close trade
              </button>
            </>
          )}
        </Menu>
      )}
      {menu?.type === 'more' && (
        <Menu
          at={menu.at}
          label="More tabs"
          onClose={() => {
            setMenu(null)
          }}
        >
          {menu.ids.map((k) => {
            const i = byId.get(k)
            if (!i) return null
            return (
              <button
                key={k}
                type="button"
                role="menuitem"
                onClick={() => {
                  select(k)
                }}
              >
                {i.name} <span className="mut m">{i.trades.length}</span>
                <span className={`m ${tone(total(i))}`}>{inr(total(i))}</span>
              </button>
            )
          })}
        </Menu>
      )}
      {menu?.type === 'plus' && (
        <Menu
          at={menu.at}
          label="Open a tab"
          wide
          onClose={() => {
            setMenu(null)
          }}
        >
          <input
            type="search"
            placeholder="Find an instrument"
            aria-label="Find an instrument"
            autoComplete="off"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
            }}
          />
          {(() => {
            const q = query.trim().toLowerCase()
            const match = (i: LiveInstrument) => i.name.toLowerCase().includes(q)
            const hid = hidden
              .map((k) => byId.get(k))
              .filter((i): i is LiveInstrument => !!i && i.trades.length > 0 && match(i))
            const idle = [...byId.values()].filter(
              (i) => !tabs.includes(i.instrumentId) && !i.trades.length && match(i),
            )
            const item = (i: LiveInstrument) => (
              <button
                key={i.instrumentId}
                type="button"
                role="menuitem"
                onClick={() => {
                  select(i.instrumentId)
                }}
              >
                <span>
                  <b>{i.name}</b>
                  <small>
                    {i.trades.length
                      ? `${String(i.trades.length)} open ${i.trades.length > 1 ? 'trades' : 'trade'}`
                      : i.exchange}
                  </small>
                </span>
                {i.trades.length > 0 && <span className={`m ${tone(total(i))}`}>{inr(total(i))}</span>}
              </button>
            )
            return (
              <>
                {hid.length > 0 && (
                  <>
                    <div className="lb">Hidden, still trading</div>
                    {hid.map(item)}
                  </>
                )}
                {idle.length > 0 && (
                  <>
                    <div className="lb">No open trades</div>
                    {idle.map(item)}
                  </>
                )}
                {!hid.length && !idle.length && <div className="lb">No instrument matches that name</div>}
              </>
            )
          })()}
        </Menu>
      )}

      {dialog && dlgInst && dialog.type === 'all' && dlgInst.trades.length > 0 && (
        <CloseAllDialog
          inst={dlgInst}
          busy={busy}
          onCancel={() => {
            setDialog(null)
          }}
          onConfirm={(pause) => void confirmClose(dialog, pause)}
        />
      )}
      {dialog && dlgInst && dialog.type !== 'all' && dlgTrade && (
        <CloseTradeDialog
          inst={dlgInst}
          trade={dlgTrade}
          part={dialog.type === 'part'}
          busy={busy}
          onCancel={() => {
            setDialog(null)
          }}
          onConfirm={(q) => void confirmClose(dialog, q)}
        />
      )}
    </div>
  )
}
