import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'

import { ApiError, apiBlob, errorMessage } from '@desk/api-client'
import { ErrorBanner, Ico, Loading } from '@desk/ui-kit'
import { registryKeys, useRegistryDetail, type Strategy } from '../../shared/registry'
import { noPdfApi, rulesPdfPath } from './rulesPdf'
import { StateChip } from './StateChip'
import './strategy.css'

/** One strategy: its rules, as the owner's rule book (PDF) from the backend. View only. */
export function StrategyRulesPage() {
  const { strategyId = '' } = useParams()
  const detail = useRegistryDetail(strategyId)
  const strategy = detail.data

  if (detail.isPending) return <Loading height={320} />
  if (!strategy) {
    const missing = detail.error instanceof ApiError && detail.error.status === 404
    return (
      <div className="stack" style={{ gap: 16 }}>
        <Back />
        <h1 className="page-title">{missing ? 'No such strategy' : 'Could not load the strategy'}</h1>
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
      <header className="strategy-head">
        <div className="strategy-title">
          <h1 className="page-title">{strategy.name}</h1>
          <StateChip state={strategy.state} />
        </div>
        <span className="strategy-meta muted numeric">
          {strategy.strategyId} · v{strategy.version} · {strategy.instruments.join(', ')} ·{' '}
          {strategy.timeframe}
        </span>
      </header>
      <RulesPdf detail={strategy} />
    </div>
  )
}

function Back() {
  return (
    <Link className="strategy-back" to="/strategies">
      <Ico name="left" /> All strategies
    </Link>
  )
}

function RulesPdf({ detail: strategy }: { detail: Strategy }) {
  const pdf = useQuery({
    queryKey: registryKeys.rulesPdf(strategy.strategyId, strategy.version),
    queryFn: () => apiBlob(rulesPdfPath(strategy.strategyId)),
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
            (GET {rulesPdfPath(strategy.strategyId)}). Update and restart the backend.
          </>
        ) : (
          <>
            <strong>Could not load the rules PDF.</strong> {errorMessage(pdf.error)}{' '}
            <button type="button" className="button-secondary" onClick={() => void pdf.refetch()}>
              Try again
            </button>
          </>
        )}
      </div>
    )
  }
  return (
    <PdfFrame
      key={String(strategy.version)}
      blob={pdf.data}
      name={strategy.name}
      file={`${strategy.strategyId}-v${String(strategy.version)}-rules.pdf`}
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
        <a className="button-secondary" href={url} target="_blank" rel="noreferrer">
          Open the PDF
        </a>
        <a className="button-secondary" href={url} download={file}>
          Save the PDF
        </a>
      </div>
      <iframe className="strategy-pdf" src={url} title={`Rules of ${name} (PDF)`} />
    </>
  )
}
