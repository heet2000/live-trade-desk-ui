import crypticNames from '@desk/config/cryptic-names'
import { expect, it } from 'vitest'

/** Only the names: no file is loaded. */
const files = Object.keys(
  import.meta.glob([
    '../../../../{apps,packages,scripts}/**/*.{ts,tsx,js,mjs,css}',
    '!**/{node_modules,dist,coverage,playwright-report,test-results}/**',
  ]),
).map((file) => file.replace(/^(\.\.\/)+/, ''))

/** Short words that everyone reads: `e2e` tests of the whole page, `d.ts` types. */
const SHORT_WORDS = ['e2e', 'd', 'ui', 'app']
/** Names that a tool or a CI check asks for. */
const GIVEN = [/^vitest-setup$/, /^check-coverage-paths$/]

/** Why the name of a file is not clear; undefined when it is. */
const problem = (file: string) => {
  const name = (file.split('/').at(-1) ?? '').replace(/\.(ts|tsx|js|mjs|css)$/, '')
  if (GIVEN.some((given) => given.test(name))) return undefined
  if (/[-_]/.test(name)) return 'write it in camelCase, a component in PascalCase'
  const words = name.split(/[.]|(?=[A-Z])/).map((word) => word.toLowerCase())
  return words.find((word) => !SHORT_WORDS.includes(word) && (word.length < 3 || crypticNames.includes(word)))
}

it('every file has a name that says what is in it', () => {
  expect(files.length).toBeGreaterThan(80)
  expect(files.filter((file) => problem(file) !== undefined)).toEqual([])
})

it('finds a file name that is not clear', () => {
  const names = ['src/cfg.ts', 'src/desk-store.ts', 'src/orderMsg.tsx', 'src/ab.ts']
  expect(names.filter((name) => problem(name) === undefined)).toEqual([])
  expect(problem('src/deskStore.test.ts')).toBeUndefined()
})
