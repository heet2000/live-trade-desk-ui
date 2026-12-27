import { ApiError } from '@desk/api-client'

/** Where the backend serves a strategy's rules as a PDF. */
export const rulesPdfPath = (id: string) => `/api/v1/strategies/${encodeURIComponent(id)}/rules.pdf`

/** A 404 or 501 without an error code: this backend version has no rules PDF API. */
export function noPdfApi(error: unknown): boolean {
  return error instanceof ApiError && error.code === null && (error.status === 404 || error.status === 501)
}
