import { useState } from 'react'

import {
  Button,
  Chip,
  ErrorBanner,
  Figures,
  LoadError,
  Loading,
  Notice,
  Panel,
  SwitchButton,
  TextField,
} from '@desk/ui-kit'
import { inr } from '../../shared/trading'
import { LIMITS, limitOf, useRisk, useSaveRisk, type Risk } from '../../shared/riskLimits'

/** Limits for the whole paper account. They only keep new trades from opening. Every change is saved at once. */
export function RiskPanel() {
  const risk = useRisk()
  return (
    <Panel
      title="Risk limits"
      subtitle="They stop new trades. Open trades keep their stops."
      actions={risk.data && <LimitsChip risk={risk.data} />}
    >
      {risk.error && <LoadError error={risk.error} missing="Risk limits need" />}
      {risk.isPending && <Loading />}
      {risk.data && <Limits risk={risk.data} />}
    </Panel>
  )
}

function LimitsChip({ risk }: { risk: Risk }) {
  const enabledLimitCount = LIMITS.filter(({ name }) => typeof risk[name] === 'number').length
  if (enabledLimitCount === 0)
    return (
      <Chip tone="warn" icon="warn">
        All {LIMITS.length} are off
      </Chip>
    )
  return (
    <Chip tone="positive" icon="check">
      {enabledLimitCount} of {LIMITS.length} on
    </Chip>
  )
}

const percent = (value: number) => `${value.toFixed(2)}%`
/** "₹1,500 (1.50%)"; only "₹0" when nothing is lost. */
const loss = (amount: number, share: number) =>
  Math.round(amount) === 0 ? inr(0) : `${inr(amount, false)} (${percent(share)})`

function Limits({ risk }: { risk: Risk }) {
  const save = useSaveRisk()
  const { account } = risk
  const saved = {
    dailyLossPercent: risk.dailyLossPercent ?? null,
    maxDrawdownPercent: risk.maxDrawdownPercent ?? null,
    maxOpenTrades: risk.maxOpenTrades ?? null,
    trendRiskPercent: risk.trendRiskPercent ?? null,
  }
  return (
    <>
      {account && (
        <>
          <Figures
            plain
            items={[
              { label: 'Account', value: inr(account.value, false) },
              { label: 'Lost today', value: loss(account.lostToday, account.lostTodayPercent) },
              { label: 'Below highest', value: loss(account.drawdown, account.drawdownPercent) },
            ]}
          />
          {account.heldBack && <Notice tone="warn">No new trade opens now: {account.heldBack}.</Notice>}
          {!account.engineRunning && (
            <Notice tone="warn">The trading engine is not running. These are its last numbers.</Notice>
          )}
        </>
      )}
      <div className="limit-cards">
        {LIMITS.map((limit) => (
          <LimitCard
            key={limit.name}
            limit={limit}
            saved={saved[limit.name]}
            busy={save.isPending}
            onSave={(value) => {
              save.mutate({ ...saved, [limit.name]: value, countDrawdownAfresh: false })
            }}
          />
        ))}
      </div>
      <ErrorBanner error={save.error} />
      {saved.maxDrawdownPercent !== null && (
        <Notice
          action={
            <Button
              disabled={save.isPending}
              onClick={() => {
                save.mutate({ ...saved, countDrawdownAfresh: true })
              }}
            >
              Count from now
            </Button>
          }
        >
          The drawdown is counted from the highest value of the account. Count it from the value now, and new
          trades can open again.
        </Notice>
      )}
    </>
  )
}

/** One limit: a switch, and its number. A number is saved when the field is left or with Enter. */
function LimitCard({
  limit,
  saved,
  busy,
  onSave,
}: {
  limit: (typeof LIMITS)[number]
  saved: number | null
  busy: boolean
  onSave: (value: number | null) => void
}) {
  /** What is typed and not saved yet. null: the field shows what is saved. */
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? String(saved ?? '')
  const limitEnabled = saved !== null || draft !== null
  const value = limitOf(text, limit.whole)
  const wrong = value === undefined
  const store = () => {
    if (draft === null || wrong) return
    setDraft(null)
    if (value !== saved) onSave(value)
  }
  return (
    <form
      className="limit-card"
      onSubmit={(event) => {
        event.preventDefault()
        store()
      }}
    >
      <TextField
        // switched on: the number is the next thing to type
        key={String(limitEnabled)}
        autoFocus={draft === ''}
        label={limit.label}
        action={
          <SwitchButton
            label={`${limit.label}: on`}
            checked={limitEnabled}
            disabled={busy}
            onChange={(checked) => {
              setDraft(checked ? '' : null)
              if (!checked && saved !== null) onSave(null)
            }}
          />
        }
        mono
        unit={limit.unit}
        inputMode={limit.whole ? 'numeric' : 'decimal'}
        autoComplete="off"
        placeholder={limitEnabled ? 'Type a number' : 'Off'}
        disabled={!limitEnabled}
        value={text}
        invalid={wrong}
        noteTone={wrong ? 'negative' : ''}
        note={
          wrong
            ? limit.whole
              ? 'Enter a whole number from 1 to 100.'
              : 'Enter a number above 0 and up to 100.'
            : limit.note
        }
        onChange={(event) => {
          setDraft(event.target.value)
        }}
        onBlur={store}
      />
    </form>
  )
}
