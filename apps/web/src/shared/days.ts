/** Dates as the backend sends them ("2026-12-24", a day in India) and as the pages write them. */

export const startOfDay = (iso: string) => new Date(`${iso.length === 7 ? `${iso}-01` : iso}T00:00:00Z`)

/** "December 2026" */
export const monthName = (month: string) =>
  startOfDay(month).toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' })

/** "30 Dec 2026" */
export const dayName = (day: string) =>
  startOfDay(day).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

/** "24 Dec" */
export const shortDay = (day: string) =>
  startOfDay(day).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })
