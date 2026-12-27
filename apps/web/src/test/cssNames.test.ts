import crypticNames from '@desk/config/cryptic-names'
import { expect, it } from 'vitest'

/** Short words of colours and headings that are fine as a variable of the theme but not as a class. */
const CRYPTIC_IN_CSS = [...crypticNames, 'hdr', 'mut', 'neg', 'pos', 'seg']

const stylesheets = import.meta.glob<string>(['../**/*.css', '../../../../packages/*/src/**/*.css'], {
  query: '?raw',
  import: 'default',
  eager: true,
})
const components = import.meta.glob<string>(['../**/*.tsx', '../../../../packages/*/src/**/*.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

const matches = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((match) => match[1] ?? '')

/** The classes, keyframes and containers that a stylesheet makes. */
const namesOfCss = (css: string) => [
  ...matches(css.replace(/\/\*[^]*?\*\//g, ''), /\.([a-zA-Z][\w-]*)/g),
  ...matches(css, /@keyframes ([\w-]+)/g),
  ...matches(css, /container: ([\w-]+)/g),
]

/** The classes written out in `className="…"` and in the fixed text of className={`…`}. */
const namesOfTsx = (code: string) =>
  [
    ...matches(code, /className="([^"]*)"/g),
    ...matches(code, /className=\{`([^`]*)`/g).map((text) => text.replace(/\$\{[^}]*\}/g, ' ')),
  ].flatMap((text) => text.split(/\s+/).filter(Boolean))

/** Names with a word under three letters, a number, or a word that only its writer understands. */
const unclear = (names: string[]) =>
  names.filter((name) =>
    name.split('-').some((word) => !/^[a-z]{3,}$/.test(word) || CRYPTIC_IN_CSS.includes(word)),
  )

it('every CSS class, keyframe and container has a clear name', () => {
  expect(Object.keys(stylesheets).length).toBeGreaterThan(4)
  const names = Object.values(stylesheets).flatMap(namesOfCss)
  expect(names).toEqual(expect.arrayContaining(['live-trade-name', 'live-toast-enter', 'button-secondary']))
  expect(unclear(names)).toEqual([])
})

it('every class in a component has a clear name', () => {
  const names = Object.values(components).flatMap(namesOfTsx)
  expect(names).toEqual(expect.arrayContaining(['live-trade-name', 'page-title']))
  expect(unclear(names)).toEqual([])
})

it('finds the names that are not clear', () => {
  const css =
    '.lv-who .m, .btn2:hover { opacity: 0.5; }\n@keyframes lv-up0 { }\n.live-row { container: pl / size; }'
  expect(unclear(namesOfCss(css))).toEqual(['lv-who', 'm', 'btn2', 'lv-up0', 'pl'])
  const code = 'className="num wide" className={`live-row r2${bad ? "" : ""} e`}'
  expect(unclear(namesOfTsx(code))).toEqual(['num', 'r2', 'e'])
})
