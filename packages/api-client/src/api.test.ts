import { afterEach, describe, expect, it, vi } from 'vitest'

import { api, ApiError, apiBlob, canRetry, errorMessage, isMissingApi, TIME_LIMIT_MS } from './api'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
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
    const error = await api('/api/v1/live/trades/gp-1/levels').catch((error: unknown) => error)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 409,
      code: 'STOP_WRONG_SIDE',
      message: 'The stop must be below 9,820.',
    })
  })

  it('keeps plain string details, with no code', () => {
    const error = new ApiError(404, 'Not Found')
    expect(error.code).toBeNull()
    expect(error.message).toBe('Not Found')
  })

  it('falls back to the status when the detail is neither', () => {
    expect(new ApiError(500, { other: 1 }).message).toBe('Request failed (500)')
  })

  it('lists FastAPI validation errors by field', async () => {
    // the text that the backend sends, as it is
    const body =
      '{"detail":[{"type":"missing","loc":["body","email"],"msg":"Field required","input":{}},' +
      '{"type":"missing","loc":["body","password"],"msg":"Field required","input":{}},' +
      '{"type":"value_error","msg":"No field"}]}'
    answer(422, JSON.parse(body))
    const error = await api('/api/auth/login').catch((error: unknown) => error)
    expect(errorMessage(error)).toBe('email: Field required; password: Field required; No field')
  })

  it('never gives an empty message for a list it does not know', () => {
    expect(errorMessage(new ApiError(422, [{ other: 1 }]))).toBe('Request failed (422)')
    expect(errorMessage(new ApiError(422, []))).toBe('Request failed (422)')
  })
})

describe('answers', () => {
  it('keeps the bytes of a PDF exactly', async () => {
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0xff, 0x00, 0xe2])
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(new Response(bytes, { status: 200, headers: { 'Content-Type': 'application/pdf' } })),
      ),
    )
    const blob = await apiBlob('/api/v1/strategies/x/rules.pdf')
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(bytes)
  })

  it('turns an error answer to a PDF request into an ApiError with its code', async () => {
    answer(404, { detail: { code: 'STRATEGY_NOT_FOUND', message: 'There is no strategy x.' } })
    await expect(apiBlob('/api/v1/strategies/x/rules.pdf')).rejects.toMatchObject({
      status: 404,
      code: 'STRATEGY_NOT_FOUND',
    })
  })

  it('keeps the status text when the error body is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('oops', { status: 501, statusText: 'Not Implemented' }))),
    )
    await expect(api('/api/x')).rejects.toMatchObject({ status: 501, message: 'Not Implemented' })
  })

  it('gives nothing for 204 and text for a text answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 204 }))),
    )
    expect(await api('/api/x')).toBeUndefined()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('a,b', { status: 200 }))),
    )
    expect(await api('/api/x.csv')).toBe('a,b')
  })

  it('sends JSON with its content type and the session cookie', async () => {
    const fetchMock = vi.fn<(path: string, init: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(
        new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } }),
      ),
    )
    vi.stubGlobal('fetch', fetchMock)
    expect(await api('/api/x', { method: 'POST', json: { qty: 1 } })).toEqual({ ok: true })
    const init = fetchMock.mock.calls[0]?.[1]
    expect(init?.body).toBe('{"qty":1}')
    expect(init?.credentials).toBe('include')
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json')
  })

  it('tells the app when the session is gone, but not for the sign-in calls', async () => {
    const events = new EventTarget()
    const seen = vi.fn()
    events.addEventListener('desk:unauthorized', seen)
    vi.stubGlobal('window', events)
    answer(401, { detail: 'Not signed in' })
    await expect(api('/api/v1/live')).rejects.toBeInstanceOf(ApiError)
    expect(seen).toHaveBeenCalledTimes(1)
    answer(401, { detail: 'Wrong password' })
    await expect(api('/api/auth/login')).rejects.toBeInstanceOf(ApiError)
    expect(seen).toHaveBeenCalledTimes(1)
  })
})

describe('no answer', () => {
  /** A server that takes the request and then says nothing. */
  const silent = () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_path: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => {
              reject(new DOMException('aborted', 'AbortError'))
            })
          }),
      ),
    )
  }

  it('stops waiting after the time limit and says what to do', async () => {
    silent()
    const reading = expect(api('/api/v1/live')).rejects.toMatchObject({
      code: 'TIMEOUT',
      message: 'The desk did not answer in time. Try again.',
    })
    const changing = expect(api('/api/v1/live/kill-switch', { method: 'POST' })).rejects.toMatchObject({
      code: 'TIMEOUT',
      message: 'The desk did not answer in time. Check if it was done before you try again.',
    })
    await vi.advanceTimersByTimeAsync(TIME_LIMIT_MS)
    await Promise.all([reading, changing])
  })

  it('leaves no timer behind once the answer is there', async () => {
    vi.useFakeTimers()
    answer(200, {})
    await api('/api/x')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('says that the desk cannot be reached, not "Failed to fetch"', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    )
    await expect(api('/api/x')).rejects.toMatchObject({
      code: 'NO_CONNECTION',
      message: 'The desk cannot be reached. Is it running?',
    })
  })

  it('tries again after a server error or no connection, not after a refusal or a long wait', () => {
    expect(canRetry(new ApiError(503, 'down'))).toBe(true)
    expect(canRetry(new ApiError(0, { code: 'NO_CONNECTION', message: '' }))).toBe(true)
    expect(canRetry(new Error('other'))).toBe(true)
    expect(canRetry(new ApiError(0, { code: 'TIMEOUT', message: '' }))).toBe(false)
    expect(canRetry(new ApiError(404, 'Not Found'))).toBe(false)
  })

  it('knows an older backend from an answer of the API', () => {
    expect(isMissingApi(new ApiError(404, 'Not Found'))).toBe(true)
    expect(isMissingApi(new ApiError(501, 'Not Implemented'))).toBe(true)
    expect(isMissingApi(new ApiError(404, { code: 'STRATEGY_NOT_FOUND', message: 'No.' }))).toBe(false)
    expect(isMissingApi(new Error('other'))).toBe(false)
  })
})
