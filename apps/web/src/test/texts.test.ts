import { expect, it } from 'vitest'

const code = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}', '!./**'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** A broker, or the desk described as made for one market or strategy. */
const specific = (source: string) =>
  source
    .replace(/\/\*[^]*?\*\/|(?<!:)\/\/.*$/gm, '')
    .match(/\bFYERS\b|Gold ?Petal|GOLDPETAL|GOLDM\b|Plan B\b/g) ?? []

it('no text of the app names a broker, a market or a strategy: those come from the API', () => {
  expect(Object.keys(code).length).toBeGreaterThan(40)
  const found = Object.entries(code).flatMap(([file, source]) =>
    specific(source).map((name) => `${file}: ${name}`),
  )
  expect(found).toEqual([])
})

it('finds a name in a text, and leaves comments and code alone', () => {
  expect(specific('<p>Log in to FYERS</p> // FYERS sends it\n/* Gold Petal */ useFyers()')).toEqual(['FYERS'])
})
