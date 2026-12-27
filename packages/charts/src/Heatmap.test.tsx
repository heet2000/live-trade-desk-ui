import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Heatmap } from './Heatmap'

describe('Heatmap', () => {
  it('shows every cell and marks the current settings', () => {
    render(
      <Heatmap
        x="b_high_lookback"
        y="b_low_lookback"
        xValues={[15, 20]}
        yValues={[5, 10]}
        values={[
          [0.5, null],
          [1.07, -0.2],
        ]}
        current={[20, 10]}
        xLabel="High lookback"
        yLabel="Low lookback"
      />,
    )
    expect(screen.getAllByRole('cell')).toHaveLength(4)
    expect(screen.getByTitle('Current settings')).toHaveTextContent('−0.20')
    expect(screen.getByText('–')).toBeInTheDocument()
  })
})
