import { expect, it } from 'vitest'

const stylesheets = import.meta.glob<string>(['../**/*.css', '../../../../packages/*/src/**/*.css'], {
  query: '?raw',
  import: 'default',
  eager: true,
})
const components = import.meta.glob<string>(['../**/*.tsx', '!../**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** Sizes and colours that a stylesheet writes itself instead of using a variable of theme.css. */
const ownValues = (css: string) =>
  css
    .replace(/\/\*[^]*?\*\//g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(
      (line) =>
        /^font-size: [\d.]+px/.test(line) ||
        /^font-weight: \d/.test(line) ||
        /^border-radius: [\d.]+px/.test(line) ||
        (/#[\da-f]{3,8}\b|\brgba?\(/i.test(line) && !line.startsWith('box-shadow:')),
    )

/** Buttons and fields that are written by hand although packages/ui-kit has them. */
const ownCopies = (code: string) =>
  [
    ...code.matchAll(
      /<button[^]{0,80}?className="(?:button|button-secondary|button-danger|button-quiet|icon-button)"|className="(?:notice|field|dialog|menu|chip|empty-state|bar)"|<table className="data"/g,
    ),
  ].map((match) => match[0].replace(/\s+/g, ' '))

it('every size and colour comes from the variables of theme.css', () => {
  const files = Object.entries(stylesheets).filter(([file]) => !file.endsWith('/theme.css'))
  expect(files.length).toBeGreaterThan(4)
  expect(files.flatMap(([file, css]) => ownValues(css).map((line) => `${file}: ${line}`))).toEqual([])
})

it('every variable that is used is there', () => {
  const css = Object.values(stylesheets).join('\n')
  const made = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]))
  const fromComponents = Object.values(components).join('\n')
  const missing = [...css.matchAll(/var\((--[\w-]+)/g)]
    .map((match) => match[1] ?? '')
    .filter((name) => !made.has(name) && !fromComponents.includes(`'${name}'`))
  expect(missing).toEqual([])
})

it('pages use the shared components instead of a copy', () => {
  expect(Object.keys(components).length).toBeGreaterThan(15)
  expect(
    Object.entries(components).flatMap(([file, code]) => ownCopies(code).map((copy) => `${file}: ${copy}`)),
  ).toEqual([])
})

it('finds own values and copies', () => {
  expect(ownValues('.x {\n  font-size: 13px;\n  color: #fff;\n  gap: 8px;\n}')).toEqual([
    'font-size: 13px;',
    'color: #fff;',
  ])
  expect(ownCopies('<button type="button" className="button-secondary">')).toHaveLength(1)
  expect(ownCopies('<Button kind="danger">')).toEqual([])
})
