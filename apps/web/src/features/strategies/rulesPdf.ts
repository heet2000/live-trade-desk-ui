/** Where the backend serves a strategy's rules as a PDF. */
export const rulesPdfPath = (id: string) => `/api/v1/strategies/${encodeURIComponent(id)}/rules.pdf`
