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

/** Fetch with the session cookie; a non-2xx answer becomes an ApiError (and 401 tells the app). */
async function request(path: string, init: RequestInit & { json?: unknown } = {}): Promise<Response> {
  const { json, headers, ...rest } = init
  const response = await fetch(path, {
    credentials: 'include',
    ...rest,
    headers: (() => {
      const responseHeaders = new Headers(headers)
      if (json !== undefined) responseHeaders.set('Content-Type', 'application/json')
      return responseHeaders
    })(),
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })
  if (!response.ok) {
    let detail: unknown = response.statusText
    try {
      const body = (await response.json()) as { detail?: unknown }
      detail = body.detail ?? detail
    } catch {
      // body was not JSON; keep the status text
    }
    if (response.status === 401 && !path.startsWith('/api/auth/')) {
      window.dispatchEvent(new CustomEvent('desk:unauthorized'))
    }
    throw new ApiError(response.status, detail)
  }
  return response
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const response = await request(path, init)
  if (response.status === 204) return undefined as T
  const type = response.headers.get('content-type') ?? ''
  return (type.includes('application/json') ? await response.json() : await response.text()) as T
}

/** A binary answer (a PDF), untouched. */
export async function apiBlob(path: string): Promise<Blob> {
  return (await request(path)).blob()
}
