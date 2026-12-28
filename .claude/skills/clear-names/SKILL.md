---
name: clear-names
description: Naming rule of this repo. Use whenever you write or change any code here (components, hooks, tests, scripts, CSS) and before every commit. Every name must say what it holds, so that the owner understands it without asking; no short names or aliases.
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

2. A library's own docs often use a short name. Do not copy it: write the full word.
3. The only short names that are allowed are in `SHORT_NAMES` of `packages/config/eslint.js`. Do not add one, and never
   switch the rule off for a file or a line, without asking the owner.
4. Keys of the API and the WebSocket and the colour variables of the Figma file keep their names.
5. Before a commit, read every name in `git diff` once more.
6. When you find an unclear name that was there before, rename it everywhere it is used (`grep` for it, also in tests
   and docs). When a cryptic word gets past ESLint, add it to `packages/config/crypticNames.json`.
