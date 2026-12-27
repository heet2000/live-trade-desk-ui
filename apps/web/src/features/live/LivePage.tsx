import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { errorMessage } from '@desk/api-client'
import { LIVE_CHANNEL, ticksChannel, useDesk } from '@desk/live-stream'
import type { DeskStatus, LiveInstrument, LiveSnapshot, LiveTrade } from '@desk/live-stream'
import { useUi } from '../../lib/ui'
import { tradedInstruments, useRegistry } from '../../shared/registry'
import { DeskStreamContext, useChannels } from '../../shared/stream'
import { AllView } from './AllView'
import { Chart } from './Chart'
import { asInstrument, useChartInstruments } from './chartApi'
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
  | { type: 'tab'; id: string; position: MenuAt }
  | { type: 'row'; trade: LiveTrade; position: MenuAt }
  | { type: 'plus'; position: MenuAt }
  | { type: 'more'; ids: string[]; position: MenuAt }

type DialogState =
  { type: 'one' | 'part'; instrumentId: string; tradeKey: string } | { type: 'all'; instrumentId: string }

const SORTS: SortOrder[] = ['oldest', 'best', 'worst']

/** Live Trades: one Chrome-style tab per instrument with every open paper trade and its live P&L. */
export function LivePage() {
  return (
    <>
      <h1 className="screen-reader-only">Live paper trades</h1>
      <LiveBody />
    </>
  )
}

function LiveBody() {
  useChannels([LIVE_CHANNEL])
  const query = useLiveSnapshot()
  const live = useDesk((state) => state.live)
  const liveAt = useDesk((state) => state.liveAt)
  const heardAt = useDesk((state) => state.heardAt)
  const status = useDesk((state) => state.status)
  const snapshot = live ?? query.data ?? null
  if (!snapshot) {
    if (query.isError && notBuilt(query.error)) {
      return (
        <div className="live">
          <Empty title="Live trades need a newer backend">
            <p>Update the backend and restart it. Every other page works.</p>
          </Empty>
        </div>
      )
    }
    if (query.isError) {
      return (
        <div className="live">
          <Empty title="Could not load live trades">
            <p>{errorMessage(query.error)}</p>
            <button type="button" className="button-secondary" onClick={() => void query.refetch()}>
              Try again
            </button>
          </Empty>
        </div>
      )
    }
    return (
      <div className="live">
        <div className="live-strip" />
        <LoadingShapes />
      </div>
    )
  }
  return <Desk snapshot={snapshot} liveAt={liveAt} heardAt={heardAt} status={status} />
}

/** The ticks of one instrument, while its tab is there. */
function TickChannel({ instrumentId }: { instrumentId: string }) {
  useChannels([ticksChannel(instrumentId)])
  return null
}

function useNow(durationMs: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now())
    }, durationMs)
    return () => {
      clearInterval(id)
    }
  }, [durationMs])
  return now
}

function Desk({
  snapshot,
  liveAt,
  heardAt,
  status,
}: {
  snapshot: LiveSnapshot
  liveAt: number
  heardAt: number
  status: DeskStatus
}) {
  const navigate = useNavigate()
  const timeZone = useUi((state) => state.timeZone)
  const stream = useContext(DeskStreamContext)
  const tell = useToast((state) => state.tell)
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
  const ticks = useDesk((state) => state.ticks)
  const shown = useMemo(() => atTicks(snapshot, ticks), [snapshot, ticks])
  // and every other instrument that has a chart
  const charts = useChartInstruments()
  const byId = useMemo(
    () =>
      new Map([
        ...(charts.data ?? []).map(
          (listed) => [listed.instrumentId, asInstrument(listed, ticks[listed.instrumentId])] as const,
        ),
        ...shown.instruments.map((instrument) => [instrument.instrumentId, instrument] as const),
      ]),
    [shown, charts.data, ticks],
  )
  const strategies = useRegistry()
  const traded = useMemo(() => tradedInstruments(strategies.data), [strategies.data])
  // The chart of the page without a trade: what a strategy trades, also while the engine has no price yet.
  const homeId =
    traded.find((id) => byId.has(id)) ?? (strategies.isPending ? '' : charts.data?.[0]?.instrumentId)
  const home = shown.instruments[0] ?? byId.get(homeId ?? '')
  const chartIds = useRef<string[] | null>(null)
  useEffect(() => {
    chartIds.current = charts.data?.map((listed) => listed.instrumentId) ?? null // not known: no tab goes
  }, [charts.data])
  const stale = pricesStopped(snapshot.feed, status, heardAt, now)
  const staleSince = snapshot.feed.lastTickAt
    ? stoppedAt(snapshot.feed.lastTickAt, timeZone, new Date(now))
    : null

  // Trades this page asked to close: read by the snapshot effect, which must not re-run when it changes.
  const closingRef = useRef(closing)
  useEffect(() => {
    closingRef.current = closing
  }, [closing])

  // ------------------------------------------------------------ react to each new snapshot
  const previousSnapshot = useRef<LiveSnapshot | null>(null)
  useEffect(() => {
    const previous = previousSnapshot.current
    previousSnapshot.current = snapshot
    const result = reconcile(
      useTabs.getState(),
      snapshot.instruments,
      previous ? openCounts(previous) : null,
      chartIds.current,
    )
    if (result.state !== useTabs.getState()) set(() => result.state)
    if (result.opened.length) {
      setFreshTabs((previous) => new Set([...previous, ...result.opened]))
      setTimeout(() => {
        setFreshTabs((previous) => new Set([...previous].filter((key) => !result.opened.includes(key))))
      }, 6_000)
    }
    const events = diff(previous, snapshot)
    const gone = new Set(
      events.filter((event) => event.kind === 'closed').map((liveEvent) => liveEvent.trade.tradeKey),
    )
    if (gone.size) setClosing((previous) => new Set([...previous].filter((key) => !gone.has(key))))

    const added = events
      .filter((event) => event.kind === 'opened')
      .map((liveEvent) => liveEvent.trade.tradeKey)
    if (added.length) {
      setFreshRows((previous) => new Set([...previous, ...added]))
      setTimeout(() => {
        setFreshRows((previous) => new Set([...previous].filter((key) => !added.includes(key))))
      }, 2_400)
    }

    // closed by the user (one or many) -> one toast; hit by a stop or target -> say which
    const closedByUser = events.filter(
      (event) =>
        event.kind === 'closed' &&
        (event.exit?.reason === 'manual' || closingRef.current.has(event.trade.tradeKey)),
    )
    if (closedByUser.length > 1) {
      const booked = closedByUser.reduce(
        (sum, event) => sum + (event.kind === 'closed' ? (event.exit?.pnl ?? 0) : 0),
        0,
      )
      const instrument = closedByUser[0]?.instrument
      tell({
        icon: 'check',
        tone: 'positive',
        text: `Closed ${String(closedByUser.length)} ${instrument?.name ?? ''} trades. Booked ${inr(booked)}.`,
      })
    }
    for (const event of events) {
      if (event.kind === 'opened' && event.firstInInstrument) {
        tell({
          icon: 'arrowUp',
          tone: 'dimmed',
          text: `${event.instrument.name}: ${event.trade.strategyName} ${event.trade.side === 'buy' ? 'bought' : 'sold'} ${qty(event.instrument, event.trade.qty)}.`,
          action: {
            label: 'Open tab',
            run: () => {
              set((state) => show(state, event.instrument.instrumentId))
            },
          },
          durationMs: 7_000,
        })
      } else if (event.kind === 'failed') {
        tell({
          icon: 'warn',
          tone: 'negative',
          text: `${tradeName(event.instrument, event.trade)} is still open. ${event.trade.statusMessage ?? 'The close order was rejected.'}`,
          action: {
            label: 'Try again',
            run: () => {
              set((state) => show(state, event.instrument.instrumentId))
              setDialog({
                type: 'one',
                instrumentId: event.instrument.instrumentId,
                tradeKey: event.trade.tradeKey,
              })
            },
          },
          durationMs: 0,
        })
        setClosing((previous) => new Set([...previous].filter((key) => key !== event.trade.tradeKey)))
      } else if (event.kind === 'closed' && closedByUser.length === 1 && closedByUser[0] === event) {
        tell({
          icon: 'check',
          tone: 'positive',
          text: `Closed ${tradeName(event.instrument, event.trade)}. Booked ${inr(event.exit?.pnl ?? 0)}.`,
        })
      } else if (event.kind === 'closed' && !closedByUser.includes(event)) {
        const why = event.exit ? (EXIT_WORD[event.exit.reason] ?? 'Closed').toLowerCase() : 'closed'
        tell({
          icon: event.exit?.reason === 'target' ? 'check' : 'arrowDown',
          tone: event.exit?.reason === 'target' ? 'positive' : 'dimmed',
          text: `${event.instrument.name}: ${why} hit on ${tradeName(event.instrument, event.trade)}. Booked ${inr(event.exit?.pnl ?? 0)}.`,
        })
      }
    }
    if (selected && gone.has(selected)) {
      setSelected(null)
      setEdit(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per snapshot
  }, [snapshot])

  // "Close all" progress ends when none of its trades is left
  const instrument = active === ALL ? null : (byId.get(active) ?? null)
  const progressView =
    instrument && progress?.instrumentId === instrument.instrumentId
      ? (() => {
          const left = progress.keys.filter((key) =>
            instrument.trades.some((trade) => trade.tradeKey === key),
          ).length
          return { sent: progress.keys.length, done: progress.keys.length - left }
        })()
      : null
  // adjusted while rendering, as React advises for state that follows other values
  if (progressView && progressView.done >= progressView.sent) setProgress(null)

  // a filter whose last trade closed goes back to All
  if (filter && instrument && !instrument.trades.some((trade) => trade.strategyName === filter))
    setFilter(null)

  // Esc: an edit first, then the side panel (menus and dialogs handle their own Esc)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || menu || dialog) return
      if (edit) setEdit(null)
      else if (selected) {
        const key = selected
        setSelected(null)
        requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-k="${key}"]`)?.focus())
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [edit, selected, menu, dialog])

  // ------------------------------------------------------------ actions
  const select = (id: string) => {
    set((state) => show(state, id))
    setFilter(null)
    setSelected(null)
    setEdit(null)
    setMenu(null)
  }

  const hideTabs = useCallback(
    (ids: string[]) => {
      const before = useTabs.getState()
      const was = { tabs: before.tabs, hidden: before.hidden, active: before.active }
      set((state) => hide(state, ids))
      setSelected(null)
      setEdit(null)
      setMenu(null)
      const running = ids.reduce((sum, instrumentId) => sum + (byId.get(instrumentId)?.trades.length ?? 0), 0)
      const first = byId.get(ids[0] ?? '')
      tell({
        icon: 'eye',
        tone: 'dimmed',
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
        durationMs: 8_000,
      })
    },
    [byId, set, tell],
  )

  const fail = (error: unknown, what: string) => {
    tell({
      icon: 'warn',
      tone: 'negative',
      text: notBuilt(error)
        ? `${what} needs a newer backend. Update the backend and restart it.`
        : `${what} failed. ${errorMessage(error)}`,
      durationMs: 0,
    })
  }

  const confirmClose = async (dialog: DialogState, extra: number | boolean | null) => {
    setBusy(true)
    try {
      if (dialog.type === 'all') {
        const instrument = byId.get(dialog.instrumentId)
        const keys = instrument?.trades.map((trade) => trade.tradeKey) ?? []
        await closeInstrument(dialog.instrumentId, extra === true)
        setClosing((previous) => new Set([...previous, ...keys]))
        if (keys.length > 1) setProgress({ instrumentId: dialog.instrumentId, keys })
      } else {
        await closeTrade(dialog.tradeKey, typeof extra === 'number' ? extra : null)
        if (dialog.type === 'one') setClosing((previous) => new Set([...previous, dialog.tradeKey]))
        else {
          const instrument = byId.get(dialog.instrumentId)
          const trade = instrument?.trades.find((candidate) => candidate.tradeKey === dialog.tradeKey)
          if (instrument && trade && typeof extra === 'number')
            tell({
              icon: 'check',
              tone: 'positive',
              text: `Closing ${qty(instrument, extra)}. ${qty(instrument, trade.qty - extra)} stays open.`,
            })
        }
      }
      setDialog(null)
    } catch (error) {
      setDialog(null)
      fail(error, dialog.type === 'all' ? 'Close all' : 'Close')
    } finally {
      setBusy(false)
    }
  }

  const saveLevels = async (
    instrument: LiveInstrument,
    trade: LiveTrade,
    stop: number,
    target: number | null,
    undo: boolean,
  ) => {
    const old = { stop: trade.stop, target: trade.target }
    setSaving(true)
    try {
      await setLevels(trade.tradeKey, stop, target)
      setEdit(null)
      tell({
        icon: 'check',
        tone: 'positive',
        text:
          stop === trade.entry && stop !== old.stop && target === old.target
            ? `Stop moved to entry, ${price(trade.entry, instrument.priceDecimals)}.`
            : 'Saved. The new levels are live.',
        ...(undo
          ? {
              action: {
                label: 'Undo',
                run: () => {
                  setLevels(trade.tradeKey, old.stop, old.target).catch((error: unknown) => {
                    fail(error, 'Undo')
                  })
                },
              },
              durationMs: 8_000,
            }
          : {}),
      })
    } catch (error) {
      fail(error, 'Saving the stop and target')
    } finally {
      setSaving(false)
    }
  }

  // ------------------------------------------------------------ view
  const banner = stale ? (
    <StaleBanner
      since={staleSince}
      engineOff={status === 'live' && snapshot.feed.status === 'offline'}
      reconnecting={status === 'reconnecting'}
      onReconnect={() => {
        stream?.close()
        stream?.connect()
        tell({ icon: 'check', tone: 'dimmed', text: 'Reconnecting to live prices…' })
      }}
    />
  ) : null

  const selectedTrade =
    instrument && selected ? (instrument.trades.find((trade) => trade.tradeKey === selected) ?? null) : null
  const tapeOf = (instrument: LiveInstrument | undefined) =>
    instrument ? (
      <LiveTape
        instrument={instrument}
        ticks={ticks[instrument.instrumentId]}
        timeZone={timeZone}
        now={now}
      />
    ) : null
  const watched = new Set([
    ...(home ? [home.instrumentId] : []),
    ...tabs,
    ...shown.instruments.map((instrument) => instrument.instrumentId),
  ])
  const allTotal = shown.instruments.reduce((sum, instrument) => sum + total(instrument), 0)
  const hiddenWithTrades = hidden.filter(
    (instrumentId) => (byId.get(instrumentId)?.trades.length ?? 0) > 0,
  ).length
  const dialogInstrument = dialog ? byId.get(dialog.instrumentId) : undefined
  const dialogTrade =
    dialog && dialog.type !== 'all'
      ? dialogInstrument?.trades.find((trade) => trade.tradeKey === dialog.tradeKey)
      : undefined

  return (
    <div className={`live${stale ? ' stale' : ''}`}>
      {[...watched].map((instrumentId) => (
        <TickChannel key={instrumentId} instrumentId={instrumentId} />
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
        onMove={(id, step) => {
          set((state) => move(state, id, step))
        }}
        onMenu={(id, element, offset) => {
          setMenu({ type: 'tab', id, position: menuAt(element, 260, 220, offset) })
        }}
        onPlus={(element) => {
          setQuery('')
          setMenu((menu) =>
            menu?.type === 'plus' ? null : { type: 'plus', position: menuAt(element, 324, 380) },
          )
        }}
        onMore={(ids, element) => {
          setMenu({ type: 'more', ids, position: menuAt(element) })
        }}
      />
      {active === ALL || !instrument ? (
        <AllView
          snapshot={shown}
          order={tabs}
          hidden={new Set(hidden)}
          stale={stale}
          timeZone={timeZone}
          banner={banner}
          chart={home ? <Chart instrument={home} timeZone={timeZone} /> : null}
          tape={tapeOf(shown.instruments.length > 1 ? undefined : home)}
          onShow={select}
          onStrategies={() => void navigate('/strategies')}
        />
      ) : (
        <InstrumentView
          instrument={instrument}
          stale={stale}
          timeZone={timeZone}
          filter={filter}
          sort={sort}
          selected={selected}
          edit={edit}
          closing={closing}
          progress={progressView}
          fresh={freshRows}
          banner={banner}
          chartOnly={
            !traded.includes(instrument.instrumentId) &&
            !shown.instruments.some(
              (listedInstrument) => listedInstrument.instrumentId === instrument.instrumentId,
            )
          }
          chart={<Chart instrument={instrument} timeZone={timeZone} />}
          tape={tapeOf(instrument)}
          onFilter={setFilter}
          onSort={() => {
            setSort((sortOrder) => SORTS[(SORTS.indexOf(sortOrder) + 1) % SORTS.length] ?? 'oldest')
          }}
          onSelect={(tradeKey) => {
            setEdit(null)
            setSelected((current) => (current === tradeKey ? null : tradeKey))
          }}
          onClose={(trade) => {
            setDialog({ type: 'one', instrumentId: instrument.instrumentId, tradeKey: trade.tradeKey })
          }}
          onRowMenu={(trade, element) => {
            setMenu({ type: 'row', trade, position: menuAt(element, 260, 190, -232) })
          }}
          onCloseAll={() => {
            setDialog({ type: 'all', instrumentId: instrument.instrumentId })
          }}
          onHide={() => {
            hideTabs([instrument.instrumentId])
          }}
          onDragStop={(trade, stop) => {
            const base = edit?.tradeKey === trade.tradeKey ? edit : editFor(instrument, trade)
            setEdit({ ...base, stopText: price(stop, instrument.priceDecimals) })
          }}
          onDragEnd={(trade) => {
            setSelected(trade.tradeKey)
          }}
          side={
            selectedTrade ? (
              <SidePanel
                instrument={instrument}
                trade={selectedTrade}
                edit={edit?.tradeKey === selectedTrade.tradeKey ? edit : null}
                saving={saving}
                timeZone={timeZone}
                tick={liveAt}
                onEdit={setEdit}
                onCancelEdit={() => {
                  setEdit(null)
                }}
                onSave={() => {
                  if (!edit) return
                  const check = checkEdit(instrument, selectedTrade, edit)
                  if (check.stopOk && check.targetOk)
                    void saveLevels(instrument, selectedTrade, check.stop, check.target, true)
                }}
                onClosePart={() => {
                  setDialog({
                    type: 'part',
                    instrumentId: instrument.instrumentId,
                    tradeKey: selectedTrade.tradeKey,
                  })
                }}
                onClose={() => {
                  setDialog({
                    type: 'one',
                    instrumentId: instrument.instrumentId,
                    tradeKey: selectedTrade.tradeKey,
                  })
                }}
                onDismiss={() => {
                  const tradeKey = selectedTrade.tradeKey
                  setSelected(null)
                  setEdit(null)
                  requestAnimationFrame(() =>
                    document.querySelector<HTMLElement>(`[data-k="${tradeKey}"]`)?.focus(),
                  )
                }}
              />
            ) : null
          }
        />
      )}

      {menu?.type === 'tab' && (
        <Menu
          position={menu.position}
          label="Tab"
          onClose={() => {
            setMenu(null)
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              set((state) => move(state, menu.id, -1))
              setMenu(null)
            }}
          >
            Move left<kbd>⌥ ←</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              set((state) => move(state, menu.id, 1))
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
              hideTabs(tabs.filter((instrumentId) => instrumentId !== menu.id))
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
                className="negative"
                onClick={() => {
                  select(menu.id)
                  setDialog({ type: 'all', instrumentId: menu.id })
                }}
              >
                {(() => {
                  const tradeCount = byId.get(menu.id)?.trades.length ?? 0
                  return tradeCount > 1 ? `Close all ${String(tradeCount)} trades` : 'Close the trade'
                })()}
              </button>
            </>
          )}
        </Menu>
      )}
      {menu?.type === 'row' && instrument && (
        <Menu
          position={menu.position}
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
                setEdit(editFor(instrument, menu.trade))
              }}
            >
              Change stop or target
            </button>
          )}
          {canStopToEntry(instrument, menu.trade) && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(null)
                void saveLevels(instrument, menu.trade, menu.trade.entry, menu.trade.target, true)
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
                setDialog({
                  type: 'part',
                  instrumentId: instrument.instrumentId,
                  tradeKey: menu.trade.tradeKey,
                })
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
                className="negative"
                onClick={() => {
                  setMenu(null)
                  setDialog({
                    type: 'one',
                    instrumentId: instrument.instrumentId,
                    tradeKey: menu.trade.tradeKey,
                  })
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
          position={menu.position}
          label="More tabs"
          onClose={() => {
            setMenu(null)
          }}
        >
          {menu.ids.map((instrumentId) => {
            const instrument = byId.get(instrumentId)
            if (!instrument) return null
            return (
              <button
                key={instrumentId}
                type="button"
                role="menuitem"
                onClick={() => {
                  select(instrumentId)
                }}
              >
                {instrument.name} <span className="dimmed number">{instrument.trades.length}</span>
                <span className={`number ${tone(total(instrument))}`}>{inr(total(instrument))}</span>
              </button>
            )
          })}
        </Menu>
      )}
      {menu?.type === 'plus' && (
        <Menu
          position={menu.position}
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
            onChange={(event) => {
              setQuery(event.target.value)
            }}
          />
          {(() => {
            const search = query.trim().toLowerCase()
            const match = (instrument: LiveInstrument) => instrument.name.toLowerCase().includes(search)
            const hid = hidden
              .map((instrumentId) => byId.get(instrumentId))
              .filter(
                (instrument): instrument is LiveInstrument =>
                  !!instrument && instrument.trades.length > 0 && match(instrument),
              )
            const idle = [...byId.values()].filter(
              (instrument) =>
                !tabs.includes(instrument.instrumentId) && !instrument.trades.length && match(instrument),
            )
            const item = (instrument: LiveInstrument) => (
              <button
                key={instrument.instrumentId}
                type="button"
                role="menuitem"
                onClick={() => {
                  select(instrument.instrumentId)
                }}
              >
                <span>
                  <b>{instrument.name}</b>
                  <small>
                    {instrument.trades.length
                      ? `${String(instrument.trades.length)} open ${instrument.trades.length > 1 ? 'trades' : 'trade'}`
                      : instrument.exchange}
                  </small>
                </span>
                {instrument.trades.length > 0 && (
                  <span className={`number ${tone(total(instrument))}`}>{inr(total(instrument))}</span>
                )}
              </button>
            )
            return (
              <>
                {hid.length > 0 && (
                  <>
                    <div className="menu-label">Hidden, still trading</div>
                    {hid.map(item)}
                  </>
                )}
                {idle.length > 0 && (
                  <>
                    <div className="menu-label">No open trades</div>
                    {idle.map(item)}
                  </>
                )}
                {!hid.length && !idle.length && (
                  <div className="menu-label">No instrument matches that name</div>
                )}
              </>
            )
          })()}
        </Menu>
      )}

      {dialog && dialogInstrument && dialog.type === 'all' && dialogInstrument.trades.length > 0 && (
        <CloseAllDialog
          instrument={dialogInstrument}
          busy={busy}
          onCancel={() => {
            setDialog(null)
          }}
          onConfirm={(pause) => void confirmClose(dialog, pause)}
        />
      )}
      {dialog && dialogInstrument && dialog.type !== 'all' && dialogTrade && (
        <CloseTradeDialog
          instrument={dialogInstrument}
          trade={dialogTrade}
          part={dialog.type === 'part'}
          busy={busy}
          onCancel={() => {
            setDialog(null)
          }}
          onConfirm={(quantity) => void confirmClose(dialog, quantity)}
        />
      )}
    </div>
  )
}
