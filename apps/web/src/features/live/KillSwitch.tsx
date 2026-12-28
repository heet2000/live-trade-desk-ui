import { useRef, useState } from 'react'

import { errorMessage, isMissingApi } from '@desk/api-client'
import { useDesk } from '@desk/live-stream'
import { Icon } from '@desk/ui-kit'
import { StopEverythingDialog } from './Dialogs'
import { useStopEverything } from './liveQueries'
import { inr, total } from './tradeNumbers'
import { useToast } from './toastStore'

/** The rail's Kill switch: closes every trade in every tab and pauses every strategy for today. */
export function KillSwitchButton({ className }: { className: string }) {
  const [open, setOpen] = useState(false)
  const live = useDesk((state) => state.live)
  const stop = useStopEverything()
  // set on the click itself: the mutation's own isPending comes a moment later, too late for a double click
  const sending = useRef(false)
  const [busy, setBusy] = useState(false)
  const tell = useToast((state) => state.tell)
  const count = live?.instruments.reduce((sum, instrument) => sum + instrument.trades.length, 0) ?? 0
  const booked = live?.instruments.reduce((sum, instrument) => sum + total(instrument), 0) ?? 0
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          stop.reset()
          setOpen(true)
        }}
      >
        <Icon name="power" size={20} />
        Kill switch
      </button>
      {open && (
        <StopEverythingDialog
          count={count}
          booked={booked}
          busy={busy}
          error={
            stop.error
              ? isMissingApi(stop.error)
                ? 'The kill switch needs a newer backend. Update the backend and restart it.'
                : errorMessage(stop.error)
              : null
          }
          onCancel={() => {
            setOpen(false)
          }}
          onConfirm={() => {
            if (sending.current) return
            sending.current = true
            setBusy(true)
            stop.mutate(undefined, {
              onSettled: () => {
                sending.current = false
                setBusy(false)
              },
              onSuccess: () => {
                setOpen(false)
                tell({
                  icon: 'power',
                  tone: 'negative',
                  text: `Stopped. ${String(count)} trades are closing, booking about ${inr(booked)}. All strategies are paused.`,
                })
              },
            })
          }}
        />
      )}
    </>
  )
}
