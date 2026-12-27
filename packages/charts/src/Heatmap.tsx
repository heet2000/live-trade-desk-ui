import { num } from '@desk/ui-kit/format'

interface Props {
  x: string
  y: string
  xValues: number[]
  yValues: number[]
  /** sharpe[i][j] for xValues[i] (rows) and yValues[j] (columns) */
  values: (number | null)[][]
  current: [number, number] | null
  xLabel: string
  yLabel: string
}

/** Sharpe for each parameter pair; the current setting is outlined. Diverging colour around zero. */
export function Heatmap({ xValues, yValues, values, current, xLabel, yLabel }: Props) {
  const flat = values.flat().filter((v): v is number => v !== null)
  const maxAbs = Math.max(0.01, ...flat.map((v) => Math.abs(v)))
  const bg = (v: number | null) => {
    if (v === null) return 'var(--panel-2)'
    const a = Math.min(1, Math.abs(v) / maxAbs)
    return `color-mix(in srgb, ${v >= 0 ? 'var(--pos)' : 'var(--neg)'} ${String(Math.round(15 + a * 60))}%, var(--panel-2))`
  }
  return (
    <div className="table-wrap">
      <table
        className="data"
        style={{ textAlign: 'center' }}
        aria-label={`Sharpe by ${xLabel} and ${yLabel}`}
      >
        <thead>
          <tr>
            <th scope="col" style={{ textAlign: 'left' }}>
              <span className="sr-only">
                {xLabel} by {yLabel}
              </span>
              <span aria-hidden="true">
                ↓ {xLabel.split(' ')[0]} · {yLabel.split(' ')[0]} →
              </span>
            </th>
            {yValues.map((y) => (
              <th key={y} scope="col" style={{ textAlign: 'center' }}>
                {num(y, 0)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {xValues.map((x, i) => (
            <tr key={x}>
              <th scope="row" style={{ textAlign: 'left' }}>
                {num(x, 0)}
              </th>
              {yValues.map((y, j) => {
                const v = values[i]?.[j] ?? null
                const isCurrent = current?.[0] === x && current[1] === y
                return (
                  <td
                    key={y}
                    className="num"
                    style={{
                      background: bg(v),
                      outline: isCurrent ? '2px solid var(--accent)' : undefined,
                      outlineOffset: -2,
                      fontWeight: isCurrent ? 600 : 400,
                    }}
                    title={isCurrent ? 'Current settings' : undefined}
                  >
                    {num(v, 2)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
