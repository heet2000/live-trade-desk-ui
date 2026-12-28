import { useState } from 'react'

import { isMissingApi } from '@desk/api-client'
import { Button, Checkbox, ErrorBanner, Figures, Loading, Notice, Panel, TextField } from '@desk/ui-kit'
import { inr } from '../../shared/trading'
import { LIMITS, limitOf, useRisk, useSaveRisk, type LimitName, type Risk } from './riskLimits'

/** Limits for the whole paper account. They only keep new trades from opening. */
export function RiskPanel() {
  const risk = useRisk()
  return (
    <Panel title="Risk limits" subtitle="They stop new trades. Open trades keep their stops.">
      {isMissingApi(risk.error) ? (
        <Notice>Risk limits need a newer backend. Update the backend and restart it.</Notice>
      ) : (
        <ErrorBanner error={risk.error} />
      )}
      {risk.isPending && <Loading />}
      {risk.data && <Limits risk={risk.data} />}
    </Panel>
  )
}

const percent = (value: number) => `${value.toFixed(2)}%`

function Limits({ risk }: { risk: Risk }) {
  const save = useSaveRisk()
  const [texts, setTexts] = useState(
    () =>
      Object.fromEntries(LIMITS.map(({ name }) => [name, String(risk[name] ?? '')])) as Record<
        LimitName,
        string
      >,
  )
  const [afresh, setAfresh] = useState(false)
  const values = LIMITS.map(({ name, whole }) => [name, limitOf(texts[name], whole)] as const)
  const wrong = new Set(values.filter(([, value]) => value === undefined).map(([name]) => name))
  const { account } = risk
  return (
    <>
      {account && (
        <>
          <Figures
            items={[
              { label: 'Account value', value: inr(account.value, false) },
              {
                label: 'Lost today',
                value: `${inr(account.lostToday, false)} (${percent(account.lostTodayPercent)})`,
              },
              {
                label: 'Below the highest value',
                value: `${inr(account.drawdown, false)} (${percent(account.drawdownPercent)})`,
              },
              { label: 'Open trades', value: account.openTrades },
            ]}
          />
          {account.heldBack && <Notice>No new trade opens now: {account.heldBack}.</Notice>}
          {!account.engineRunning && (
            <Notice>The trading engine is not running. These are its last numbers.</Notice>
          )}
        </>
      )}
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate(
            { ...Object.fromEntries(values), countDrawdownAfresh: afresh },
            {
              onSuccess: () => {
                setAfresh(false)
              },
            },
          )
        }}
      >
        <div className="form-grid with-notes">
          {LIMITS.map(({ name, label, note, whole }) => (
            <TextField
              key={name}
              label={label}
              inputMode={whole ? 'numeric' : 'decimal'}
              autoComplete="off"
              placeholder="Off"
              value={texts[name]}
              invalid={wrong.has(name)}
              noteTone={wrong.has(name) ? 'negative' : ''}
              note={
                wrong.has(name)
                  ? whole
                    ? 'Enter a whole number from 1 to 100, or leave it empty.'
                    : 'Enter a number above 0 and up to 100, or leave it empty.'
                  : note
              }
              onChange={(event) => {
                const text = event.target.value
                setTexts((old) => ({ ...old, [name]: text }))
                save.reset()
              }}
            />
          ))}
        </div>
        <Checkbox checked={afresh} onChange={setAfresh}>
          Count the drawdown from the account value now. New trades can then open again.
        </Checkbox>
        <ErrorBanner error={save.error} />
        {save.isSuccess && <Notice>Risk limits saved.</Notice>}
        <div className="step-actions">
          <Button kind="primary" type="submit" disabled={save.isPending || wrong.size > 0}>
            Save risk limits
          </Button>
        </div>
      </form>
    </>
  )
}
