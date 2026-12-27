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

function isCoded(d: unknown): d is { code: string; message: string } {
  return (
    typeof d === 'object' &&
    d !== null &&
    typeof (d as { code?: unknown }).code === 'string' &&
    typeof (d as { message?: unknown }).message === 'string'
  )
}

/** Human-readable message for any thrown value (FastAPI validation errors included). */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (Array.isArray(err.detail)) {
      return err.detail
        .map((d: unknown) => {
          const item = d as { loc?: unknown[]; msg?: string }
          const field = Array.isArray(item.loc) ? String(item.loc[item.loc.length - 1]) : ''
          return field ? `${field}: ${item.msg ?? ''}` : (item.msg ?? '')
        })
        .join('; ')
    }
    return err.message
  }
  return err instanceof Error ? err.message : String(err)
}

/** Fetch with the session cookie; a non-2xx answer becomes an ApiError (and 401 tells the app). */
async function request(path: string, init: RequestInit & { json?: unknown } = {}): Promise<Response> {
  const { json, headers, ...rest } = init
  const res = await fetch(path, {
    credentials: 'include',
    ...rest,
    headers: (() => {
      const h = new Headers(headers)
      if (json !== undefined) h.set('Content-Type', 'application/json')
      return h
    })(),
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })
  if (!res.ok) {
    let detail: unknown = res.statusText
    try {
      const body = (await res.json()) as { detail?: unknown }
      detail = body.detail ?? detail
    } catch {
      // body was not JSON; keep the status text
    }
    if (res.status === 401 && !path.startsWith('/api/auth/')) {
      window.dispatchEvent(new CustomEvent('desk:unauthorized'))
    }
    throw new ApiError(res.status, detail)
  }
  return res
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const res = await request(path, init)
  if (res.status === 204) return undefined as T
  const type = res.headers.get('content-type') ?? ''
  return (type.includes('application/json') ? await res.json() : await res.text()) as T
}

/** A binary answer (a PDF), untouched. */
export async function apiBlob(path: string): Promise<Blob> {
  return (await request(path)).blob()
}

/** Download a server-side CSV export as a file. */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const text = await api<string>(path)
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
