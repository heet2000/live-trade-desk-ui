import { useParams } from 'react-router'

import { ErrorBanner, Loading, Panel } from '@desk/ui-kit'
import { dateTime } from '@desk/ui-kit/format'
import { useUi } from '../../lib/ui'
import { STATE_LABEL, useAudit, useRegistryDetail } from '../../shared/registry'
import { ruleSections } from './rules'

/** A strategy's overview, view only: its rules as the backend registered them, its versions and its audit trail. */
export function StrategyOverview() {
  const { strategyId: id = '' } = useParams()
  const tz = useUi((s) => s.tz)
  const detail = useRegistryDetail(id)
  const audit = useAudit(id)
  if (detail.isPending) return <Loading />
  if (detail.isError) return <ErrorBanner error={detail.error} />
  const d = detail.data
  const sections = ruleSections(d.spec)
  return (
    <div className="stack" style={{ gap: 16 }}>
      {d.description && <p className="muted">{d.description}</p>}
      <Panel title="Rules" subtitle={`Version ${String(d.version ?? '–')}, as registered in the backend`}>
        {sections.length ? (
          <div className="stack" style={{ gap: 16 }}>
            {sections.map((s) => (
              <section key={s.title} aria-label={s.title}>
                <h3 className="nav-title">{s.title}</h3>
                <dl className="lc-alloc">
                  {s.rows.map((r) => (
                    <div key={r.label}>
                      <dt className="muted">{r.label}</dt>
                      <dd className="num">{r.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        ) : (
          <p className="muted">
            {d.codeModule
              ? `The rules are written in code (${d.codeModule}) in the backend.`
              : 'The backend sent no rules for this strategy.'}
          </p>
        )}
      </Panel>
      <Panel title="Versions" subtitle="Each version is fixed once registered">
        <div className="stack" style={{ gap: 6 }}>
          {d.versions.map((v) => (
            <span key={v.version} className="muted mono">
              v{v.version} · {v.sha256.slice(0, 12)} · {v.note}
            </span>
          ))}
        </div>
      </Panel>
      <Panel title="Audit trail">
        <ErrorBanner error={audit.error} />
        <div className="stack" style={{ gap: 6 }}>
          {audit.data?.map((a) => (
            <span key={a.id} className="muted">
              {dateTime(Date.parse(a.changedAt), tz)} · {a.actor} ·{' '}
              {a.fromState ? STATE_LABEL[a.fromState] : 'new'} → {STATE_LABEL[a.toState]}
              {a.reason ? ` · ${a.reason}` : ''}
            </span>
          ))}
        </div>
      </Panel>
    </div>
  )
}
