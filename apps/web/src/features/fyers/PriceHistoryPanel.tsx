import { Button, Chip, ErrorBanner, Loading, Panel, ProgressBar, Row, Switch } from '@desk/ui-kit'
import { inWords } from '../../shared/words'
import {
  isSyncing,
  useFyers,
  useFyersDatasets,
  useSyncNow,
  useSyncOptions,
  type FyersDataset,
  type FyersStatus,
} from './fyersQueries'
import { newestInWords } from './newestInWords'

const STATE_WORD: Record<FyersDataset['state'], string> = {
  current: 'up to date',
  stale: 'behind',
  partial: 'history not complete',
  missing: 'not downloaded',
}

/** The saved 1-minute candles: how new they are, and a button that brings them up to date. */
export function PriceHistoryPanel() {
  const query = useFyers()
  const settings = query.data
  const datasets = useFyersDatasets(isSyncing(settings?.sync))
  const files = datasets.data?.base ?? []
  const behind = files.filter((file) => file.state !== 'current').length
  return (
    <Panel
      title="Price history"
      subtitle={datasets.data && newestInWords(files)}
      actions={
        files.length > 0 &&
        (behind > 0 ? (
          <Chip tone="warn">{behind} behind</Chip>
        ) : (
          <Chip tone="positive" icon="check">
            Up to date
          </Chip>
        ))
      }
    >
      <ErrorBanner error={query.error ?? datasets.error} />
      {datasets.isPending && <Loading />}
      {datasets.data && (
        <ul className="history-files" aria-label="Saved price history">
          {files.map((file) => (
            <li key={file.name} title={fileInWords(file)}>
              {file.name}
            </li>
          ))}
          {settings?.includeNifty500 && (
            <li className="muted">
              NIFTY 500:{' '}
              {datasets.data.nifty500.length
                ? `${String(datasets.data.nifty500.length)} stocks`
                : 'list not downloaded yet'}
            </li>
          )}
        </ul>
      )}
      {settings && <Sync settings={settings} />}
      {settings?.includeNifty500 && <StocksBehind stocks={datasets.data?.nifty500 ?? []} />}
    </Panel>
  )
}

const fileInWords = (file: FyersDataset) =>
  `${file.description}: ${STATE_WORD[file.state]}${file.last ? `, newest candle ${file.last} (India time)` : ''}`

function Sync({ settings }: { settings: FyersStatus }) {
  const options = useSyncOptions()
  const syncNow = useSyncNow()
  const run = settings.sync
  const running = isSyncing(run)
  return (
    <>
      <div>
        <Switch
          label={`Update by itself after login, ${inWords(settings.syncTimes)}`}
          checked={settings.autoSync}
          disabled={options.isPending}
          onChange={(checked) => {
            options.mutate({ autoSync: checked, includeNifty500: settings.includeNifty500 })
          }}
        />
        <Switch
          label="Include every Nifty 500 stock"
          checked={settings.includeNifty500}
          disabled={options.isPending}
          onChange={(checked) => {
            options.mutate({ autoSync: settings.autoSync, includeNifty500: checked })
          }}
        />
      </div>
      <ErrorBanner error={options.error ?? syncNow.error} />
      <Row className="sync-row">
        <Button
          kind="primary"
          disabled={!settings.loggedIn || running || syncNow.isPending}
          onClick={() => {
            syncNow.mutate()
          }}
        >
          {running ? 'Syncing…' : 'Sync now'}
        </Button>
        <span className="muted" role="status">
          {!settings.loggedIn
            ? 'Log in to your broker first.'
            : run && `${run.message}${running && run.current ? ` Now: ${run.current}.` : ''}`}
        </span>
      </Row>
      {running && run && run.total > 0 && (
        <ProgressBar label="Sync progress" done={run.done} total={run.total} />
      )}
      {run && run.failed.length > 0 && (
        <details>
          <summary className="warn">Failed in the last sync ({run.failed.length})</summary>
          <ul className="muted">
            {run.failed.map((failure) => (
              <li key={failure}>{failure}</li>
            ))}
          </ul>
        </details>
      )}
    </>
  )
}

function StocksBehind({ stocks }: { stocks: FyersDataset[] }) {
  const behind = stocks.filter((stock) => stock.state !== 'current')
  if (!behind.length) return null
  return (
    <details>
      <summary className="muted">Nifty 500 stocks not up to date ({behind.length})</summary>
      <p className="mono muted">
        {behind.map((stock) => `${stock.name} (${STATE_WORD[stock.state]})`).join(' · ')}
      </p>
    </details>
  )
}
