import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'

import { ApiError, errorMessage, isMissingApi } from '@desk/api-client'
import { Button, ButtonLink, ErrorBanner, Icon, Loading, Notice, Panel } from '@desk/ui-kit'
import { PageTop } from '../../shared/PageTop'
import { useRegistryDetail, type Strategy } from '../../shared/registry'
import { RulesInOneMinute } from './RulesInOneMinute'
import { countOf, ruleNames, rulesPdfQuery, rulesQuery, type StrategyRules } from './strategyRules'
import './strategies.css'

/** The rules of one strategy: in one minute, and the owner's rule book (PDF). View only. */
export function StrategyRulesPage() {
  const { strategyId = '' } = useParams()
  const detail = useRegistryDetail(strategyId)
  const rules = useQuery(rulesQuery(strategyId))
  const strategy = detail.data

  if (detail.isPending || rules.isPending) return <Loading height={320} />
  if (!strategy) {
    const missing = detail.error instanceof ApiError && detail.error.status === 404
    return (
      <>
        <PageTop title={missing ? 'No such strategy' : 'Could not load the strategy'} />
        {missing ? (
          <p className="muted">There is no strategy with the id “{strategyId}”.</p>
        ) : (
          <ErrorBanner error={detail.error} />
        )}
        <Link to="/strategies">All strategies</Link>
      </>
    )
  }
  return <RuleBook strategy={strategy} book={rules.data ?? null} />
}

/** An address for the PDF, as long as the page needs it. */
function useFileAddress(file: Blob | undefined) {
  const [address, setAddress] = useState<string | null>(null)
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address exists only from here on
    setAddress(url)
    return () => {
      URL.revokeObjectURL(url)
    }
  }, [file])
  return address
}

function RuleBook({ strategy, book }: { strategy: Strategy; book: StrategyRules | null }) {
  const [params, setParams] = useSearchParams()
  const pdf = useQuery(rulesPdfQuery(strategy.strategyId, strategy.version))
  const address = useFileAddress(pdf.data)
  const file = `${strategy.strategyId}-v${String(strategy.version)}-rules.pdf`
  return (
    <>
      <PageTop
        title={`${book?.shortName ?? strategy.name} rules`}
        subtitle={book && `1 strategy, ${countOf(book.rules.length, 'rule')}: ${ruleNames(book.rules)}`}
        actions={
          address && (
            <>
              <ButtonLink href={address} target="_blank" rel="noreferrer">
                <Icon name="file" /> Open the PDF
              </ButtonLink>
              <ButtonLink href={address} download={file}>
                Save the PDF
              </ButtonLink>
            </>
          )
        }
      />
      {pdf.isError && (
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
      )}
      {book ? (
        <div className="rule-book">
          <RulesInOneMinute
            book={book}
            chosen={params.get('rule')}
            onChoose={(rule) => {
              setParams({ rule }, { replace: true })
            }}
          />
          <Panel title="In this book" className="book-chapters">
            <ol>
              {book.chapters.map((chapter) => (
                <li key={chapter.number}>
                  {/* without the PDF there is nothing to open */}
                  <a
                    href={address ? `${address}#page=${String(chapter.page)}` : undefined}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <span className="number dimmed">{chapter.number}</span>
                    <span>{chapter.title}</span>
                    <Icon name="right" />
                  </a>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      ) : (
        address && <iframe className="book-pdf" src={address} title={`Rules of ${strategy.name} (PDF)`} />
      )}
    </>
  )
}
