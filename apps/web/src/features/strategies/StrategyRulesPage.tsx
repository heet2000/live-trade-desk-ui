import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'

import { ApiError, apiBlob, errorMessage } from '@desk/api-client'
import { ErrorBanner, Ico, Loading } from '@desk/ui-kit'
import { ENGINE_LABEL, registryKeys, useRegistryDetail, type RegistryDetail } from '../../shared/registry'
import { noPdfApi, rulesPdfPath } from './rulesPdf'
import { StateChip } from './StateChip'
import './strategy.css'

/** One strategy: its rules, as the PDF the backend makes from the registered rules. View only. */
export function StrategyRulesPage() {
  const { strategyId = '' } = useParams()
  const detail = useRegistryDetail(strategyId)
  const d = detail.data

  if (detail.isPending) return <Loading height={320} />
  if (!d) {
    const missing = detail.error instanceof ApiError && detail.error.status === 404
    return (
      <div className="stack" style={{ gap: 16 }}>
        <Back />
        <h1 className="h1">{missing ? 'No such strategy' : 'Could not load the strategy'}</h1>
        {missing ? (
          <p className="muted">The backend has no registered strategy “{strategyId}”.</p>
        ) : (
          <ErrorBanner error={detail.error} />
        )}
      </div>
    )
  }
  return (
    <div className="stack" style={{ gap: 12 }}>
      <Back />
      <header className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div className="stack" style={{ gap: 6 }}>
          <div className="row" style={{ gap: 10 }}>
            <h1 className="h1">{d.name}</h1>
            <StateChip state={d.state} />
          </div>
          <span className="muted num" style={{ fontSize: 13 }}>
            {d.strategyId}
            {d.version === null ? '' : ` · v${String(d.version)}`} · {ENGINE_LABEL[d.engine]} ·{' '}
            {d.instruments.join(', ')} · {d.timeframe}
          </span>
        </div>
      </header>
      <RulesPdf detail={d} />
    </div>
  )
}

function Back() {
  return (
    <Link className="st-back" to="/strategies">
      <Ico name="left" /> All strategies
    </Link>
  )
}

function RulesPdf({ detail: d }: { detail: RegistryDetail }) {
  const pdf = useQuery({
    queryKey: registryKeys.rulesPdf(d.strategyId, d.version),
    queryFn: () => apiBlob(rulesPdfPath(d.strategyId)),
    retry: false,
    staleTime: Infinity,
  })
  if (pdf.isPending) return <Loading height={480} />
  if (pdf.isError) {
    return (
      <div className="notice" role="status">
        {noPdfApi(pdf.error) ? (
          <>
            <strong>The rules PDF is not available yet.</strong> This backend version has no rules PDF API
            (GET {rulesPdfPath(d.strategyId)}). Update and restart the backend.
          </>
        ) : (
          <>
            <strong>Could not load the rules PDF.</strong> {errorMessage(pdf.error)}{' '}
            <button type="button" className="btn2" onClick={() => void pdf.refetch()}>
              Try again
            </button>
          </>
        )}
      </div>
    )
  }
  return (
    <PdfFrame
      key={String(d.version)}
      blob={pdf.data}
      name={d.name}
      file={`${d.strategyId}${d.version === null ? '' : `-v${String(d.version)}`}-rules.pdf`}
    />
  )
}

/** The PDF in the page, plus links to open or save it (phones often show only the first page inline). */
function PdfFrame({ blob, name, file }: { blob: Blob; name: string; file: string }) {
  const [url] = useState(() => URL.createObjectURL(blob))
  const mounted = useRef(0)
  useEffect(() => {
    mounted.current += 1
    return () => {
      mounted.current -= 1
      // React may unmount and mount again at once (Strict Mode); free the PDF only when it is really gone.
      setTimeout(() => {
        if (mounted.current === 0) URL.revokeObjectURL(url)
      }, 0)
    }
  }, [url])
  return (
    <>
      <div className="row" style={{ gap: 8 }}>
        <a className="btn2" href={url} target="_blank" rel="noreferrer">
          Open the PDF
        </a>
        <a className="btn2" href={url} download={file}>
          Save the PDF
        </a>
      </div>
      <iframe className="st-pdf" src={url} title={`Rules of ${name} (PDF)`} />
    </>
  )
}
