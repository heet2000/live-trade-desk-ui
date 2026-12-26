import { afterEach, describe, expect, it, vi } from 'vitest'

import { api, ApiError, errorMessage } from './api'

afterEach(() => {
  vi.unstubAllGlobals()
})

const answer = (status: number, body: unknown) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status }))),
  )
}

describe('API errors', () => {
  it('reads a coded detail: code for the screen, message for people', async () => {
    answer(409, { detail: { code: 'STOP_WRONG_SIDE', message: 'The stop must be below 9,820.' } })
    const err = await api('/api/v1/live/trades/gp-1/levels').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({
      status: 409,
      code: 'STOP_WRONG_SIDE',
      message: 'The stop must be below 9,820.',
    })
  })

  it('keeps plain string details, with no code', () => {
    const err = new ApiError(404, 'Not Found')
    expect(err.code).toBeNull()
    expect(err.message).toBe('Not Found')
  })

  it('falls back to the status when the detail is neither', () => {
    expect(new ApiError(500, { other: 1 }).message).toBe('Request failed (500)')
  })

  it('lists FastAPI validation errors by field', () => {
    const err = new ApiError(422, [{ loc: ['body', 'qty'], msg: 'must be greater than 0' }])
    expect(errorMessage(err)).toBe('qty: must be greater than 0')
  })
})
