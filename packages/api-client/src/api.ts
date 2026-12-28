import type { components } from './schema'

/** Response and request models generated from the backend's OpenAPI schema (`make gen-types`). */
export type Schemas = components['schemas']

export class ApiError extends Error {
  readonly status: number
  readonly detail: unknown
  /** Machine-readable reason when the backend sends `detail: {code, message}` (e.g. "STOP_WRONG_SIDE"). */
  readonly code: string | null

  constructor(status: number, detail: unknown) {
    const coded = isCoded(detail) ? detail : null
    super(typeof detail === 'string' ? detail : (coded?.message ?? `Request failed (${String(status)})`))
    this.status = status
    this.detail = detail
    this.code = coded?.code ?? null
  }
}

function isCoded(data: unknown): data is { code: string; message: string } {
  return (
    typeof data === 'object' &&
    data !== null &&
    typeof (data as { code?: unknown }).code === 'string' &&
    typeof (data as { message?: unknown }).message === 'string'
  )
}

/** Human-readable message for any thrown value (FastAPI validation errors included). */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (!Array.isArray(error.detail)) return error.message
    // FastAPI's own names (`loc`, `msg`): the type is generated from the backend, so a wrong name does not compile
    const problems = (error.detail as Partial<Schemas['ValidationError']>[]).flatMap((problem) => {
      if (!problem.msg) return []
      const field = problem.loc?.at(-1)
      return field === undefined ? problem.msg : `${String(field)}: ${problem.msg}`
    })
    return problems.join('; ') || error.message
  }
  return error instanceof Error ? error.message : String(error)
}

/** No page waits longer than this for an answer. */
export const TIME_LIMIT_MS = 30_000

type RequestOptions = Omit<RequestInit, 'signal'> & { json?: unknown }

/** This backend is older than the app: it does not know the address (404 or 501 without a code of its own). */
export const isMissingApi = (error: unknown) =>
  error instanceof ApiError && error.code === null && (error.status === 404 || error.status === 501)

/** Worth another try: a server error or no connection. Not a refusal, and not an answer that took too long. */
export const canRetry = (error: unknown) =>
  !(error instanceof ApiError) || error.status >= 500 || error.code === 'NO_CONNECTION'

/** Fetch with the session cookie, and read the answer. A non-2xx answer, no connection and an answer that takes too
 * long become an ApiError (and 401 tells the app). */
async function request<T>(
  path: string,
  options: RequestOptions,
  read: (response: Response) => Promise<T>,
): Promise<T> {
  const { json, headers: given, ...rest } = options
  const headers = new Headers(given)
  if (json !== undefined) headers.set('Content-Type', 'application/json')
  const limit = new AbortController()
  const timer = setTimeout(() => {
    limit.abort()
  }, TIME_LIMIT_MS)
  try {
    const response = await fetch(path, {
      credentials: 'include',
      ...rest,
      headers,
      body: json !== undefined ? JSON.stringify(json) : rest.body,
      signal: limit.signal,
    })
    if (!response.ok) throw await refusal(path, response)
    return await read(response)
  } catch (error) {
    if (limit.signal.aborted) throw new ApiError(0, tooLate(rest.method))
    if (error instanceof TypeError)
      throw new ApiError(0, { code: 'NO_CONNECTION', message: 'The desk cannot be reached. Is it running?' })
    throw error
  } finally {
    clearTimeout(timer)
  }
}

/** A change may have been made although its answer did not come, so the text does not ask to send it again. */
const tooLate = (method = 'GET') => ({
  code: 'TIMEOUT',
  message:
    method === 'GET'
      ? 'The desk did not answer in time. Try again.'
      : 'The desk did not answer in time. Check if it was done before you try again.',
})

async function refusal(path: string, response: Response): Promise<ApiError> {
  let detail: unknown = response.statusText
  try {
    const body = (await response.json()) as { detail?: unknown }
    detail = body.detail ?? detail
  } catch {
    // body was not JSON; keep the status text
  }
  if (response.status === 401 && !path.startsWith('/api/auth/'))
    window.dispatchEvent(new CustomEvent('desk:unauthorized'))
  return new ApiError(response.status, detail)
}

export function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return request(path, options, async (response) => {
    if (response.status === 204) return undefined as T
    const type = response.headers.get('content-type') ?? ''
    return (type.includes('application/json') ? await response.json() : await response.text()) as T
  })
}

/** A binary answer (a PDF), untouched. */
export function apiBlob(path: string): Promise<Blob> {
  return request(path, {}, (response) => response.blob())
}
