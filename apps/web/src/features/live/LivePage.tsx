import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import { errorMessage, isMissingApi } from '@desk/api-client'
import { LIVE_CHANNEL, ticksChannel, useDesk } from '@desk/live-stream'
import type { DeskStatus, LiveInstrument, LiveSnapshot, LiveTrade } from '@desk/live-stream'
import { Button, EmptyState, Menu, menuAt, type MenuAt, MenuItem } from '@desk/ui-kit'
import { useDisplaySettings } from '../../lib/displaySettings'
import { DeskControls } from '../../shared/PageTop'
import { tradedInstruments, useRegistry } from '../../shared/registry'
import { DeskStreamContext, useChannels } from '../../shared/stream'
import { useToast } from '../../shared/toastStore'
import { useNow } from '../../shared/useNow'
import { asInstrument, useChartInstruments } from './chartApi'
import { CloseAllDialog, CloseTradeDialog } from './Dialogs'
import { FeedStatus } from './FeedStatus'
import { checkEdit, type Edit } from './levelEdit'
import { diff, openCounts } from './liveEvents'
import { LoadingShapes, StaleNotice } from './LiveNotices'
import { closeInstrument, closeTrade, setLevels, useLiveSnapshot } from './liveQueries'
import { LiveView } from './LiveView'
import { OpenTabDialog } from './OpenTabDialog'
import { SidePanel } from './SidePanel'
import { TabStrip } from './TabStrip'
import { ALL, hide, move, reconcile, show, useTabs } from './tabs'
import {
  atTicks,
  EXIT_WORD,
  inr,
  price,
  pricesStopped,
  qty,
  stoppedAt,
  total,
  tradeName,
  trades,
} from './tradeNumbers'
import './live.css'

type DialogState =
  { type: 'one' | 'part'; instrumentId: string; tradeKey: string } | { type: 'all'; instrumentId: string }

/** Live Trades: one tab per instrument with its chart, its open paper trades and their live P&L. */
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
    if (query.isError && isMissingApi(query.error)) {
      return (
        <div className="live">
          <EmptyState title="Live trades need a newer backend">
            <p>Update the backend and restart it. Every other page works.</p>
          </EmptyState>
        </div>
      )
    }
    if (query.isError) {
      return (
        <div className="live">
          <EmptyState title="Could not load live trades">
            <p>{errorMessage(query.error)}</p>
            <Button onClick={() => void query.refetch()}>Try again</Button>
          </EmptyState>
        </div>
      )
    }
    return (
      <div className="live">
        <LiveTop />
        <LoadingShapes />
      </div>
    )
  }
  return <Desk snapshot={snapshot} liveAt={liveAt} heardAt={heardAt} status={status} />
}

/** The bar at the top: the tabs left, the state of the prices and the kill switch right. */
function LiveTop({ children, status }: { children?: React.ReactNode; status?: React.ReactNode }) {
  return (
    <div className="live-top">
      {children}
      <div className="live-top-end">
        {status}
        <DeskControls />
      </div>
    </div>
  )
}

/** The ticks of one instrument, while its tab is there. */
function TickChannel({ instrumentId }: { instrumentId: string }) {
  useChannels([ticksChannel(instrumentId)])
  return null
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
  const timeZone = useDisplaySettings((state) => state.timeZone)
  const stream = useContext(DeskStreamContext)
  const tell = useToast((state) => state.tell)
  const { tabs, hidden, active, set } = useTabs()
  const now = useNow(1_000)

  const [selected, setSelected] = useState<string | null>(null)
  const [edit, setEdit] = useState<Edit | null>(null)
  const [saving, setSaving] = useState(false)
  const [menu, setMenu] = useState<{ id: string; position: MenuAt } | null>(null)
  const [finding, setFinding] = useState(false)
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [busy, setBusy] = useState(false)
  const [closing, setClosing] = useState<Set<string>>(new Set())
  const [freshTabs, setFreshTabs] = useState<Set<string>>(new Set())

  // what is on screen: the snapshot at the price of the newest tick
  const ticks = useDesk((state) => state.ticks)
  const depth = useDesk((state) => state.depth)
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
  const tradedBy = useMemo(
    () =>
      new Map(
        (strategies.data ?? []).flatMap((strategy) =>
          tradedInstruments([strategy]).map((id) => [id, strategy.name] as const),
        ),
      ),
    [strategies.data],
  )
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

  const tabInstrument = active === ALL ? null : (byId.get(active) ?? null)

  // Esc: an edit first, then the side panel (menus and dialogs handle their own Esc)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || menu || dialog || finding) return
      if (edit) setEdit(null)
      else if (selected) {
        const key = selected
        setSelected(null)
        requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-trade="${key}"]`)?.focus())
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [edit, selected, menu, dialog, finding])

  // ------------------------------------------------------------ actions
  const select = (id: string) => {
    set((state) => show(state, id))
    setSelected(null)
    setEdit(null)
    setMenu(null)
    setFinding(false)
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
      text: isMissingApi(error)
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
    <StaleNotice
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

  // the trade of the side panel can be in any instrument of "All live"
  const counted = tabInstrument ? [tabInstrument] : shown.instruments
  const selectedIn = counted.find((item) => item.trades.some((trade) => trade.tradeKey === selected))
  const selectedTrade = selectedIn?.trades.find((trade) => trade.tradeKey === selected)
  const shownInstrument = tabInstrument ?? home
  const watched = new Set([
    ...(home ? [home.instrumentId] : []),
    ...tabs,
    ...shown.instruments.map((instrument) => instrument.instrumentId),
  ])
  const allTotal = shown.instruments.reduce((sum, instrument) => sum + total(instrument), 0)
  const dialogInstrument = dialog ? byId.get(dialog.instrumentId) : undefined
  const dialogTrade =
    dialog && dialog.type !== 'all'
      ? dialogInstrument?.trades.find((trade) => trade.tradeKey === dialog.tradeKey)
      : undefined

  const tick = shownInstrument && ticks[shownInstrument.instrumentId]?.last

  return (
    <div className="live">
      {[...watched].map((instrumentId) => (
        <TickChannel key={instrumentId} instrumentId={instrumentId} />
      ))}
      <LiveTop
        status={
          <FeedStatus
            stale={stale}
            connected={status === 'live'}
            tick={tick}
            lastTickAt={snapshot.feed.lastTickAt}
            now={now}
          />
        }
      >
        <TabStrip
          byId={byId}
          tabs={tabs}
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
            setMenu({ id, position: menuAt(element, 260, 220, offset) })
          }}
          onPlus={() => {
            setFinding(true)
          }}
        />
      </LiveTop>
      <LiveView
        snapshot={shown}
        instrument={shownInstrument}
        counted={counted}
        chartOnly={
          tabInstrument !== null &&
          !traded.includes(tabInstrument.instrumentId) &&
          !shown.instruments.some((item) => item.instrumentId === tabInstrument.instrumentId)
        }
        strategies={strategies.data ?? []}
        ticks={shownInstrument && ticks[shownInstrument.instrumentId]}
        depth={shownInstrument && depth[shownInstrument.instrumentId]}
        stale={stale}
        notice={banner}
        timeZone={timeZone}
        now={now}
        chosen={selected}
        closing={closing}
        onChoose={(tradeKey) => {
          setEdit(null)
          setSelected((current) => (current === tradeKey ? null : tradeKey))
        }}
        onHide={() => {
          if (tabInstrument) hideTabs([tabInstrument.instrumentId])
        }}
      />
      {selectedIn && selectedTrade && (
        <SidePanel
          instrument={selectedIn}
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
            const check = checkEdit(selectedIn, selectedTrade, edit)
            if (check.stopOk && check.targetOk)
              void saveLevels(selectedIn, selectedTrade, check.stop, check.target, true)
          }}
          onStopToEntry={() => {
            void saveLevels(selectedIn, selectedTrade, selectedTrade.entry, selectedTrade.target, true)
          }}
          onClosePart={() => {
            setDialog({
              type: 'part',
              instrumentId: selectedIn.instrumentId,
              tradeKey: selectedTrade.tradeKey,
            })
          }}
          onClose={() => {
            setDialog({
              type: 'one',
              instrumentId: selectedIn.instrumentId,
              tradeKey: selectedTrade.tradeKey,
            })
          }}
          onDismiss={() => {
            const { tradeKey } = selectedTrade
            setSelected(null)
            setEdit(null)
            requestAnimationFrame(() =>
              document.querySelector<HTMLElement>(`[data-trade="${tradeKey}"]`)?.focus(),
            )
          }}
        />
      )}

      {menu && (
        <Menu
          position={menu.position}
          label="Tab"
          onClose={() => {
            setMenu(null)
          }}
        >
          <MenuItem
            shortcut="⌥ ←"
            onClick={() => {
              set((state) => move(state, menu.id, -1))
              setMenu(null)
            }}
          >
            Move left
          </MenuItem>
          <MenuItem
            shortcut="⌥ →"
            onClick={() => {
              set((state) => move(state, menu.id, 1))
              setMenu(null)
            }}
          >
            Move right
          </MenuItem>
          <hr />
          <MenuItem
            shortcut="⌥ W"
            onClick={() => {
              hideTabs([menu.id])
            }}
          >
            Hide tab
          </MenuItem>
          <MenuItem
            onClick={() => {
              hideTabs(tabs.filter((instrumentId) => instrumentId !== menu.id))
            }}
          >
            Hide other tabs
          </MenuItem>
          {(byId.get(menu.id)?.trades.length ?? 0) > 0 && (
            <>
              <hr />
              <MenuItem
                danger
                onClick={() => {
                  select(menu.id)
                  setDialog({ type: 'all', instrumentId: menu.id })
                }}
              >
                {(() => {
                  const tradeCount = byId.get(menu.id)?.trades.length ?? 0
                  return tradeCount > 1 ? `Close all ${String(tradeCount)} trades` : 'Close the trade'
                })()}
              </MenuItem>
            </>
          )}
        </Menu>
      )}
      {finding && (
        <OpenTabDialog
          instruments={[...byId.values()].filter((item) => !tabs.includes(item.instrumentId))}
          tradedBy={tradedBy}
          onOpen={select}
          onCancel={() => {
            setFinding(false)
          }}
        />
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
