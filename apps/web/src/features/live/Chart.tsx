import { lazy, Suspense, type ComponentProps } from 'react'

const PriceChart = lazy(() => import('./PriceChart'))

/** The chart, in a file of its own: the page shows prices and trades before the chart library is here. */
export function Chart(props: ComponentProps<typeof PriceChart>) {
  return (
    <Suspense fallback={<div className="live-chart" aria-busy="true" />}>
      {/* a new chart per instrument: nothing of the last one can stay behind */}
      <PriceChart key={props.instrument.instrumentId} {...props} />
    </Suspense>
  )
}
