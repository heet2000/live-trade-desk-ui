// Shared ESLint flat config for the desk's apps and packages (typed linting, React hooks).
import javascript from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import { reactRefresh } from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import { CLEAR_WORDS } from './clearNames.js'
import crypticNames from './crypticNames.json' with { type: 'json' }

/**
 * The only names under three letters: everyone reads them, or they are not ours to choose.
 * `at` a moment, `x` and `y` a place on the screen, `T` the one type of a generic; `it` and `vi` are Vitest's;
 * `ch`, `op` fields of the WebSocket, `ws` and `to` options of Vite and React Router.
 */
const SHORT_NAMES = ['id', 'ok', 'at', 'x', 'y', '_', 'T', 'it', 'vi', 'ch', 'op', 'ws', 'to']

/** names say what they hold (CLAUDE.md) */
const NAME_RULES = {
  'id-length': ['error', { min: 3, properties: 'always', exceptions: SHORT_NAMES }],
  'id-denylist': ['error', ...crypticNames],
  'id-match': ['error', CLEAR_WORDS],
}

/** The plain JavaScript files outside the packages: scripts/ and the configs. */
export const scriptsConfig = defineConfig([
  globalIgnores(['apps', 'packages/!(config)', 'docs']),
  {
    files: ['**/*.{js,mjs}'],
    extends: [javascript.configs.recommended],
    languageOptions: { globals: globals.node },
    rules: NAME_RULES,
  },
])

/**
 * @param {string} dir the package folder (import.meta.dirname)
 * @param {object[]} extra more config blocks
 * @param {string[]} looseFiles config files that no tsconfig includes (linted with a default project)
 */
export function deskConfig(dir, extra = [], looseFiles = ['*.config.ts']) {
  return defineConfig([
    globalIgnores(['dist', 'coverage', 'playwright-report', 'test-results', '**/schema.d.ts']),
    {
      files: ['**/*.{ts,tsx}'],
      extends: [
        javascript.configs.recommended,
        tseslint.configs.strictTypeChecked,
        tseslint.configs.stylisticTypeChecked,
        reactHooks.configs.flat.recommended,
        reactRefresh.configs.vite(),
      ],
      languageOptions: {
        globals: { ...globals.browser },
        parserOptions: {
          projectService: looseFiles.length ? { allowDefaultProject: looseFiles } : true,
          tsconfigRootDir: dir,
        },
      },
      rules: {
        '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
        '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
        ...NAME_RULES,
      },
    },
    ...extra,
  ])
}
