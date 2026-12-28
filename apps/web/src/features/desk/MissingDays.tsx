import { FactList, LoadError, Loading, Panel } from '@desk/ui-kit'
import { inWords } from '../../shared/words'
import { daysInWords, useCandleGaps, type CandleGaps } from './deskQueries'

const hint = (file: CandleGaps) =>
  `Missing: ${daysInWords(file.missing, file.missingCount)}. End early: ${daysInWords(file.early, file.earlyCount)}.`

/** Days on which another instrument of the exchange has candles and this one has none, or fewer. */
export function MissingDays() {
  const gaps = useCandleGaps()
  const files = gaps.data ?? []
  const withGaps = files.filter((file) => file.missingCount + file.earlyCount > 0)
  const complete = files.filter((file) => file.missingCount + file.earlyCount === 0)
  return (
    <Panel title="Missing days in price history" className="missing-days">
      {gaps.error && <LoadError error={gaps.error} missing="This check needs" />}
      {gaps.isPending && <Loading />}
      <FactList
        items={withGaps.map((file) => ({
          label: file.description,
          value: `${String(file.missingCount)}${file.earlyCount ? `, ${String(file.earlyCount)} end early` : ''}`,
          number: true,
          hint: hint(file),
        }))}
      />
      {complete.length > 0 && (
        <p className="muted">
          {withGaps.length
            ? `${inWords(complete.map((file) => file.description))} ${complete.length === 1 ? 'has' : 'have'} no gaps.`
            : 'No instrument has a gap.'}
        </p>
      )}
      {gaps.data?.length === 0 && <p className="muted">No price history is downloaded yet.</p>}
    </Panel>
  )
}
