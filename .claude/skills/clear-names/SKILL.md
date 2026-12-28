---
name: clear-names
description: Naming rule of this repo. Use whenever you write or change any code here (components, hooks, tests, scripts, CSS) and before every commit, also for file names. Every name must say what it holds, so that the owner understands it without asking; no short names or aliases.
---

1. Before you write a name, ask: does someone who has never seen this file know what it holds? If not, write the
   full word.

   | Not this | This |
   |---|---|
   | `trades.map((t) => t.pnl)` | `trades.map((trade) => trade.pnl)` |
   | `const [chosen, setQ]` | `const [chosen, setChosen]` |
   | `rMultiple` | `riskMultiple` |
   | `cfg`, `msg`, `res`, `idx`, `prev`, `orderMsg` | `config`, `message`, `response`, `index`, `previous`, `orderMessage` |
   | `import * as q from './queries'` | `import * as queries from './queries'` |
   | `.lv-who` | `.live-trade-name` |
   | file `desk-store.ts`, `utils.tsx`, `ui.ts` | `deskStore.ts`, `mockPage.tsx`, `displaySettings.ts` |

2. A library's own docs often use a short name. Do not copy it: write the full word.
3. The only short names that are allowed are in `SHORT_NAMES` of `packages/config/eslint.js`. Do not add one, and never
   switch the rule off for a file or a line, without asking the owner.
4. Keys of the API and the WebSocket and the colour variables of the Figma file keep their names.
5. Before a commit, read every name in `git diff` once more.
6. When you find an unclear name that was there before, rename it everywhere it is used (`grep` for it, also in tests
   and docs). When a cryptic word gets past ESLint, add it to `packages/config/crypticNames.json`.
7. File names: one component `PascalCase.tsx`, all other code `camelCase.ts`, a test `<name>.test.ts`. Avoid names that
   fit every file (`utils`, `helpers`, `parts`, `model`): say what is in it.
8. Renaming a file: use `git mv`, change every import, then `grep` the old name in the whole repo (also `Dockerfile`,
   `Makefile`, `.github`, `docs`, `package.json` exports). Do not rename files that CI runs by name, and never change a
   name that the API, the WebSocket or the browser's storage uses: that would break the running app.
