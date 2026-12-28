import crypticNames from './crypticNames.json' with { type: 'json' }

const capitalized = (word) => word.charAt(0).toUpperCase() + word.slice(1)

/**
 * A name of several words: none of them cryptic (`orderMsg`, `tmpPrice`), and no lone letter at its start or end
 * (`rMultiple`, `setQ`). `x` and `y` are places on the screen.
 */
export const CLEAR_WORDS = [
  '^',
  `(?!(?:${crypticNames.join('|')})(?:[A-Z0-9_]|$))`,
  `(?!.*[a-z0-9](?:${crypticNames.map(capitalized).join('|')})(?:[A-Z0-9_]|$))`,
  '(?![a-wz][A-Z])',
  '(?!.*[a-z][A-WZ]$)',
].join('')
