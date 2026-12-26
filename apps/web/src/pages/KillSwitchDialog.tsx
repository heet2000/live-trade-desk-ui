import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { ErrorBanner, Side } from '@desk/ui-kit'
import { keys, type KillSwitchPreview } from '../shared/queries'
import { api } from '@desk/api-client'
import { money, price, signClass } from '@desk/ui-kit/format'

/** "Close all positions and stop trading?" Requires typing STOP. */
export function KillSwitchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const qc = useQueryClient()
  const preview = useQuery({
    queryKey: keys.killSwitch,
    queryFn: () => api<KillSwitchPreview>('/api/paper/kill-switch'),
    enabled: open,
    refetchInterval: open ? 2_000 : false,
  })

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      setText('')
      setError(null)
      d.showModal()
    }
    if (!open && d.open) d.close()
  }, [open])

  const confirm = async () => {
    setBusy(true)
    setError(null)
    try {
      await api('/api/paper/kill-switch', { method: 'POST', json: { confirm: text } })
      await qc.invalidateQueries()
      onClose()
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  const p = preview.data
  return (
    <dialog ref={ref} className="modal" aria-labelledby="ks-title" onClose={onClose}>
      <div className="stack">
        <div className="stack" style={{ gap: 6 }}>
          <h2 id="ks-title" style={{ margin: 0, fontSize: 20 }}>
            Close all positions and stop trading?
          </h2>
          <span className="muted" style={{ fontSize: 13 }}>
            Every open position is closed at market and the strategy stays paused for the rest of this
            session.
          </span>
        </div>
        <div className="panel" style={{ padding: 14 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="muted">Will be closed</span>
            <span className="muted">Unrealised PnL</span>
          </div>
          {p?.positions.length ? (
            p.positions.map((pos) => (
              <div key={pos.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0' }}>
                <span className="row" style={{ gap: 8 }}>
                  <Side side={pos.side} />
                  <span className="num">
                    {pos.symbol} · {price(pos.size_oz)} oz @ {price(pos.entry)}
                  </span>
                </span>
                <span className={`num ${signClass(pos.unrealised)}`}>{money(pos.unrealised, true)}</span>
              </div>
            ))
          ) : (
            <div className="muted" style={{ padding: '8px 0' }}>
              No open positions.
            </div>
          )}
          <div
            className="row"
            style={{ justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: 8 }}
          >
            <span className="muted">Pending orders cancelled</span>
            <span className="num">{p?.orders.length ?? 0}</span>
          </div>
        </div>
        <div className="field">
          <label className="lbl" htmlFor="ks-confirm">
            Type STOP to confirm
          </label>
          <input
            id="ks-confirm"
            className="input num"
            autoComplete="off"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
            }}
          />
        </div>
        <ErrorBanner error={error} />
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn2" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-danger"
            disabled={text !== 'STOP' || busy}
            onClick={() => void confirm()}
          >
            Close all and stop
          </button>
        </div>
      </div>
    </dialog>
  )
}
