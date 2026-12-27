import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { Instrument } from '../shared/instruments'
import { mockApi, renderPage } from '../test/utils'
import { InstrumentsPage } from './InstrumentsPage'

const base: Instrument = {
  instrumentId: 'FX:XAUUSD',
  symbol: 'XAUUSD',
  name: 'Gold spot',
  exchange: 'FX',
  segment: 'fx_spot',
  contractType: 'spot',
  currency: 'USD',
  lotSize: 1,
  tickSize: 0.01,
  multiplier: 1,
  quoteUnit: 'USD per troy ounce',
  expiry: null,
  calendarId: 'FX',
  rollDays: 0,
  dataSymbol: 'XAUUSD',
  isProxy: false,
  hasData: true,
  notes: '',
  source: 'Dukascopy',
}
const goldm: Instrument = {
  ...base,
  instrumentId: 'MCX:GOLDM',
  symbol: 'GOLDM',
  name: 'Gold Mini futures',
  exchange: 'MCX',
  segment: 'mcx_futures',
  contractType: 'continuous',
  currency: 'INR',
  lotSize: 100,
  tickSize: 1,
  multiplier: 10,
  quoteUnit: 'INR per 10 g',
  calendarId: 'MCX',
  rollDays: 3,
  dataSymbol: 'GOLDM',
  hasData: false,
}
const calendar = {
  calendarId: 'FX',
  name: 'FX',
  timezone: 'America/New_York',
  sessions: [{ start: '18:00', end: '17:00', name: '' }],
  weekend: [5, 6],
  altEndUsStd: null,
  holidaysLoaded: 0,
  nextHoliday: null,
}

describe('InstrumentsPage', () => {
  it('lists instruments, runs data checks and estimates costs', async () => {
    const calls = mockApi({
      'GET /api/v1/instruments': [base, goldm],
      'GET /api/v1/instruments/FX%3AXAUUSD': { ...base, calendar, rolls: [], meta: {} },
      'GET /api/v1/instruments/MCX%3AGOLDM': {
        ...goldm,
        calendar: { ...calendar, calendarId: 'MCX', timezone: 'Asia/Kolkata', altEndUsStd: '23:55' },
        rolls: [],
        meta: {},
      },
      'GET /api/v1/instruments/FX%3AXAUUSD/quality': {
        instrument_id: 'FX:XAUUSD',
        bars: 1380,
        expected: 1381,
        missing: 1,
        spikes: 0,
        duplicates: 0,
        outside_session: 0,
        stale_minutes: null,
        first: null,
        last: null,
        gaps: [],
        ok: false,
      },
      'POST /api/v1/costs/estimate': {
        entry: { brokerage: 20, stt_ctt: 0, exchange: 29.4, gst: 8.9, stamp: 28, sebi: 1.4, total: 87.7 },
        roundTrip: {
          brokerage: 40,
          stt_ctt: 140.5,
          exchange: 58.9,
          gst: 17.8,
          stamp: 28,
          sebi: 2.8,
          total: 288,
        },
      },
    })
    renderPage(<InstrumentsPage />)
    expect(await screen.findByText('MCX:GOLDM')).toBeInTheDocument()
    expect(screen.getByText('NO DATA')).toBeInTheDocument()
    expect(await screen.findByText('Missing bars')).toBeInTheDocument()
    expect(await screen.findByText('none loaded')).toBeInTheDocument()

    fireEvent.click(screen.getByText('MCX:GOLDM'))
    expect(await screen.findByText(/No candles stored for this instrument yet/)).toBeInTheDocument()
    expect(await screen.findByText(/until 23:55 in US winter/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Entry price'), { target: { value: '140000' } })
    fireEvent.change(screen.getByLabelText('Exit price'), { target: { value: '140500' } })
    fireEvent.click(screen.getByRole('button', { name: 'Estimate' }))
    expect(await screen.findByText('₹288.00')).toBeInTheDocument()
    const post = calls.find((c) => c.method === 'POST')
    expect(post?.body).toMatchObject({
      segment: 'mcx_futures',
      multiplier: 10,
      entry: 140000,
      exit: 140500,
      qty: 1,
    })
  })
})
