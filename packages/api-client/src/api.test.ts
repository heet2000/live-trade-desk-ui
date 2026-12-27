import { afterEach, describe, expect, it, vi } from 'vitest'

import { api, ApiError, apiBlob, downloadFile, errorMessage } from './api'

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

  it('downloads a CSV export as a file', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('a,b\n1,2', { status: 200 }))),
    )
    const link = { href: '', download: '', click: vi.fn() }
    vi.stubGlobal('document', { createElement: vi.fn(() => link) })
    const created = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:csv')
    const revoked = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    await downloadFile('/api/journal/trades.csv', 'trades.csv')
    expect(link).toMatchObject({ href: 'blob:csv', download: 'trades.csv' })
    expect(link.click).toHaveBeenCalled()
    expect(revoked).toHaveBeenCalledWith('blob:csv')
    created.mockRestore()
    revoked.mockRestore()
  })
})
