import { create } from 'zustand'

import { TIMEFRAMES, type Timeframe } from './candles'

export type ChartStyle = 'candles' | 'line'

interface ChartView {
  timeframe: Timeframe
  style: ChartStyle
  set: (saved: Partial<Pick<ChartView, 'timeframe' | 'style'>>) => void
}

const KEY = 'desk.live.chart'

/** What was chosen last, in this browser. */
export function savedView(): Pick<ChartView, 'timeframe' | 'style'> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ChartView>
    return {
      timeframe: TIMEFRAMES.find((timeframe) => timeframe === saved.timeframe) ?? '5m',
      style: saved.style === 'line' ? 'line' : 'candles',
    }
  } catch {
    return { timeframe: '5m', style: 'candles' }
  }
}

/** Time frame and style of the chart: one choice for every instrument. */
export const useChartView = create<ChartView>()((setState, get) => ({
  ...savedView(),
  set: (saved) => {
    setState(saved)
    try {
      localStorage.setItem(KEY, JSON.stringify({ timeframe: get().timeframe, style: get().style }))
    } catch {
      // storage unavailable: the choice still holds for this visit
    }
  },
}))
