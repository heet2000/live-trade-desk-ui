import { useRef, useState } from 'react'

import { errorMessage, isMissingApi } from '@desk/api-client'
import { useDesk } from '@desk/live-stream'
import { Button, ChoiceCards, Dialog, ErrorBanner, HoldButton, Icon, Stack } from '@desk/ui-kit'
import { useStartAgain, useStopTrading } from './killSwitchQueries'
import { useRegistry } from './registry'
import { useToast } from './toastStore'
import { trades } from './trading'

const OLD_BACKEND = 'The kill switch needs a newer backend. Update the backend and restart it.'
const problemText = (error: unknown) => (isMissingApi(error) ? OLD_BACKEND : errorMessage(error))

/** Stops every strategy until a person starts it again. */
export function KillSwitchButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        kind="danger"
        aria-label="Kill switch"
        onClick={() => {
          setOpen(true)
        }}
      >
        <Icon name="power" />
        <span className="wide-label">Kill switch</span>
        <span className="narrow-label">Stop</span>
      </Button>
      {open && (
        <StopTradingDialog
          onClose={() => {
            setOpen(false)
          }}
        />
      )}
    </>
  )
}

type WithTrades = 'keep' | 'close'
const CHOICES: { value: WithTrades; label: string }[] = [
  { value: 'keep', label: 'Keep them, stops stay on' },
  { value: 'close', label: 'Close them at the market price' },
]

function StopTradingDialog({ onClose }: { onClose: () => void }) {
  const live = useDesk((state) => state.live)
  const names = (useRegistry().data ?? []).map((strategy) => strategy.name)
  const stop = useStopTrading()
  // set at once: the mutation's own isPending comes a moment later, too late for a second hold
  const sending = useRef(false)
  const [choice, setChoice] = useState<WithTrades>('keep')
  const tell = useToast((state) => state.tell)
  const count = live?.instruments.reduce((sum, instrument) => sum + instrument.trades.length, 0) ?? 0
  // An older backend does not know "keep them": it would close every trade.
  const tooOld = live !== null && live.strategiesPaused === undefined

  const send = () => {
    if (sending.current) return
    sending.current = true
    stop.mutate(choice === 'close', {
      onSettled: () => {
        sending.current = false
      },
      onSuccess: () => {
        onClose()
        tell({
          icon: 'power',
          tone: 'negative',
          text:
            choice === 'close' && count
              ? `Trading is stopped. ${trades(count)} ${count === 1 ? 'is' : 'are'} closing at the market price.`
              : 'Trading is stopped. Nothing new opens until you start it again.',
        })
      },
    })
  }

  return (
    <Dialog
      icon={{ name: 'power', tone: 'negative' }}
      title="Stop all trading?"
      text={`${names.length === 1 ? (names[0] ?? '') : 'Every strategy'} opens nothing new until you start it again.`}
      onCancel={onClose}
    >
      <Stack gap="small">
        <strong>Open trades ({count} now)</strong>
        <ChoiceCards label="Open trades" options={CHOICES} value={choice} onChange={setChoice} />
      </Stack>
      <ErrorBanner error={tooOld ? OLD_BACKEND : stop.error && problemText(stop.error)} />
      <Stack gap="small">
        <HoldButton disabled={tooOld || stop.isPending} onHeld={send}>
          {stop.isPending ? 'Stopping…' : 'Hold for 2 seconds to stop'}
        </HoldButton>
        <Button kind="quiet" data-cancel onClick={onClose}>
          Keep trading
        </Button>
      </Stack>
    </Dialog>
  )
}

/** After the kill switch: lets the strategies open trades again. */
export function StartAgainButton() {
  const start = useStartAgain()
  const tell = useToast((state) => state.tell)
  return (
    <Button
      kind="primary"
      disabled={start.isPending}
      onClick={() => {
        start.mutate(undefined, {
          onSuccess: () => {
            tell({ icon: 'check', tone: 'positive', text: 'Trading is on again.' })
          },
          onError: (error) => {
            tell({
              icon: 'warn',
              tone: 'negative',
              text: `Could not start again. ${problemText(error)}`,
              durationMs: 0,
            })
          },
        })
      }}
    >
      {start.isPending ? 'Starting…' : 'Start again'}
    </Button>
  )
}
