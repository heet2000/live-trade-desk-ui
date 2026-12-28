import { DataTable, FactList, Panel, Segmented } from '@desk/ui-kit'
import { useScreenSize } from '../../shared/useScreenSize'
import type { StrategyRules } from './strategyRules'

/** The rules beside each other, fact by fact. On a phone one rule at a time. */
export function RulesInOneMinute({
  book,
  chosen,
  onChoose,
}: {
  book: StrategyRules
  /** The name of the rule that the page was opened for. */
  chosen: string | null
  onChoose: (name: string) => void
}) {
  const phone = useScreenSize() === 'phone'
  const title = `${book.shortName} in one minute`
  if (phone) {
    const rule = book.rules.find((candidate) => candidate.name === chosen) ?? book.rules[0]
    if (!rule) return null
    return (
      <>
        {book.rules.length > 1 && (
          <Segmented
            label="Rule"
            value={rule.name}
            options={book.rules.map(({ name }) => ({ value: name, label: name }))}
            onChange={onChoose}
          />
        )}
        <Panel label={title} className="rule-facts">
          <FactList items={rule.facts.map((fact) => ({ label: fact.label, value: fact.text }))} />
        </Panel>
      </>
    )
  }
  const labels = [...new Set(book.rules.flatMap((rule) => rule.facts.map((fact) => fact.label)))]
  return (
    <Panel title={title} className="rules-table">
      <DataTable label={title}>
        <thead>
          <tr>
            <td />
            {book.rules.map((rule) => (
              <th key={rule.name} scope="col" data-chosen={rule.name === chosen || undefined}>
                {rule.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((label) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {book.rules.map((rule) => (
                <td key={rule.name} data-chosen={rule.name === chosen || undefined}>
                  {rule.facts.find((fact) => fact.label === label)?.text ?? '–'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </DataTable>
    </Panel>
  )
}
