import { useEffect, useState } from 'react'

/** The time now, new after every `durationMs`. */
export function useNow(durationMs: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now())
    }, durationMs)
    return () => {
      clearInterval(id)
    }
  }, [durationMs])
  return now
}
