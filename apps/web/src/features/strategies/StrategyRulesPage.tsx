import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'

import { ApiError, apiBlob, errorMessage, isMissingApi } from '@desk/api-client'
import { Button, ButtonLink, ErrorBanner, Icon, Loading, Notice, Row, Stack } from '@desk/ui-kit'
import { registryKeys, useRegistryDetail, type Strategy } from '../../shared/registry'
import { rulesPdfPath } from './rulesPdf'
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
      <Stack>
        <Back />
        <h1 className="page-title">{missing ? 'No such strategy' : 'Could not load the strategy'}</h1>
        {missing ? (
          <p className="muted">There is no strategy with the id “{strategyId}”.</p>
        ) : (
          <ErrorBanner error={detail.error} />
        )}
      </Stack>
    )
  }
  return (
    <Stack gap="medium">
      <Back />
      <header className="strategy-head">
        <div className="strategy-title">
          <h1 className="page-title">{strategy.name}</h1>
          <StateChip state={strategy.state} />
        </div>
        <span className="strategy-meta muted number">
          {strategy.strategyId} · v{strategy.version} · {strategy.instruments.join(', ')} ·{' '}
          {strategy.timeframe}
        </span>
      </header>
      <RulesPdf detail={strategy} />
    </Stack>
  )
}

function Back() {
  return (
    <Link className="strategy-back" to="/strategies">
      <Icon name="left" /> All strategies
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
      <Notice>
        {isMissingApi(pdf.error) ? (
          <>
            <strong>The rules PDF needs a newer backend.</strong> Update the backend and restart it.
          </>
        ) : (
          <>
            <strong>Could not load the rules PDF.</strong> {errorMessage(pdf.error)}{' '}
            <Button onClick={() => void pdf.refetch()}>Try again</Button>
          </>
        )}
      </Notice>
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
      <Row gap="small">
        <ButtonLink href={url} target="_blank" rel="noreferrer">
          Open the PDF
        </ButtonLink>
        <ButtonLink href={url} download={file}>
          Save the PDF
        </ButtonLink>
      </Row>
      <iframe className="strategy-pdf" src={url} title={`Rules of ${name} (PDF)`} />
    </>
  )
}
