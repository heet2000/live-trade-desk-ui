# Live Trade Desk UI — rules for Claude Code

The frontend of a trading desk that runs strategies on paper at live market prices: Live paper trade, Strategies, P&L, Settings. The backend
(FastAPI, WebSocket, database, trading engine, Docker stack) lives in the **Live-Trading-Dashboard** repository; this repo only talks to it over `/api`.

After any code change, use the regression-tests skill before you commit: it says which tests to write. Never commit a test that is switched off.

## Hard rules

- **Work in the owner's local folder.** Make every change directly in the owner's local checkout of this repo (the
  folder open in their editor), so they can watch the changes as they happen. Never work in a separate clone, a
  Git worktree, a temporary or cloud copy, or by editing files through the GitHub API. If the local folder is not
  available, stop and ask.
- **Paper trading only.** The UI never offers real-money trading.
- **The backend is the source of truth.** Never compute or invent trading numbers the API does not give; P&L at a
  price uses the API's `pointValue` and is labelled "about" where it is an estimate.
- **Times:** the API sends UTC; the UI shows New York time by default and can switch to UTC or IST.
- **No secrets in code or Git.** Use `.env`; commit only `.env.example`.
- **Look up library docs (Context7) before writing code with a library.** Use the latest stable versions.
- **Design:** every screen follows the desk design (`docs/design/`): tokens in `packages/ui-kit/src/theme.css`
  only (never a raw colour in a component), light and dark from the same token, the left rail, media
  queries for tablet (≤ 1100 px) and phone (≤ 760 px), the same widths as `shared/useScreenSize.ts`, visible focus, `prefers-reduced-motion` respected, a sign or word next to every colour.
- **API contract first.** A screen that needs an endpoint the backend does not have yet uses the contract in
  `docs/api/backend-contract.md` and says that it needs a newer backend on 404/501.
- **Every new piece of work goes on its own branch.** Create a custom branch from `main` first, then do all
  the work and commits there; never work on `main`.
- **Ask before every pull request.** When work is done, ask the owner whether to open a PR for it; never
  open one on your own.
- **Every pull request has a description of its own**: what it changes and why, which tests were added or
  changed, and what is left open. Never say that a check passed unless it ran. After each push to the PR's branch, update the description
  so it matches all the PR's changes; no one needs to ask for that.
- **No "Generated with Claude Code" line in a pull request description**, or any line like it.
- Small commits with clear messages.
- **CI checks run on GitHub only.** Do not run the CI checks (tests, lint, types, build) on the owner's computer, not
  before a commit, a push or a pull request. Still write and update the tests for every change, unit and regression tests. If a check fails on
  GitHub, the owner asks for the fix. CI does not run the Playwright tests (`apps/web/e2e`): when a change
  touches what they cover, say so to the owner and in the pull request.
- **Every change comes with its tests: unit and regression.** New or changed behaviour gets both in the same change.
  Unit tests alone are not enough: add regression tests too, which fail if behaviour that works today breaks
  (component or Playwright tests of the whole flow, and of the existing features the change touches). Every bug fix gets a regression test that fails without the fix.
  A feature without tests is not done.
- **A big feature change updates the README.** When a change adds, changes or removes a big feature, update this
  repo's `README.md` in the same pull request, without being asked, so it matches the code. A change that touches
  both repos updates both READMEs, each in its own repo's pull request.
- **Remove what is no longer used.** When a change replaces or drops code, delete the dead code, files,
  fixtures, tests, config, types and docs that belonged only to it, in the same change. Check with
  `grep` that nothing still refers to it.
- **Texts on the screen are generic.** Say "your broker", never a broker's name, and never describe the desk as made
  for one market or strategy. Names that come from the API (a strategy, an instrument) stay as they are.
  `src/test/texts.test.ts` checks it. Write short, plain sentences.
- **Names say what they hold. This rule comes first: the owner must understand every name without asking.**
  Variables, arguments, loop and callback names, fields, props, functions, types, **file names**, import aliases, CSS
  classes and keyframes; in the app, tests and scripts alike: `trade`, not `t`; `timeframe`, not `tf`; `startPoint`, not `p1`;
  `setQuantity`, not `setQ`. No one- or two-letter names, no cryptic short forms (`cfg`, `msg`, `res`, `idx`), also not
  as a part of a name (`orderMsg`), and no short alias because a library's docs use one. Style: `camelCase`, components
  and types `PascalCase`, constants `UPPER_CASE`. The few short names that are allowed (`id`, `ok`, `at`, `x`, `y`, ...)
  are listed in `packages/config/eslint.js`, and ESLint checks the rule on GitHub. CSS classes and
  keyframes are `kebab-case` in full words (`live-trade-name`, not `lv-who`); `src/test/cssNames.test.ts` checks them.
  The colour variables (`--pos`, `--neg`, `--act`) keep the names of the Figma file. Keys of the API and the WebSocket
  keep their names. Before every commit follow the skill `clear-names`.
- **File names follow the same rule.** Full words that say what is in the file: `tradeNumbers.ts`, not `model.ts`;
  `dependencies`, not `deps`. A file with one component has its name in `PascalCase` (`SidePanel.tsx`), every other code
  file is in `camelCase` (`deskStore.ts`), a test has the name of what it tests plus `.test`. Files that CI runs by name
  (`scripts/check-coverage-paths.mjs`, `packages/config/vitest-setup.ts`, `ci.yml`) and names that a tool asks for stay.
  `src/test/fileNames.test.ts` checks it.
- **A rename must not break anything.** Rename a file or a name everywhere it is used, in the same commit (imports,
  tests, docs, Dockerfile, CI, package exports). Names that other programs read (API fields, addresses, WebSocket
  channels, keys in the browser's storage) keep their names.
- **One look, written once.** Sizes, spaces, corners and colours come from the variables in
  `packages/ui-kit/src/theme.css`; never write a size or a colour of your own. A thing that appears on two pages is a
  component of `packages/ui-kit` with its style in `components.css`, and every page uses it (`Button`, `TextField`,
  `Notice`, `Dialog`, `Menu`, ...). `style={{...}}` only for a place or a size that is calculated while the page runs.
  `src/test/cssVariables.test.ts` checks it. Follow the skill `shared-components`.
- **Built for any strategy.** The page draws what the API sends (trades, `plannedEntries`, P&L) and never names a
  strategy or a rule in the code, so a new strategy shows up without a change here.

## Where things are

- pnpm + Turborepo workspace. App `apps/web` (React, TypeScript, Vite, TanStack Query, React Router); packages
  `packages/ui-kit` (variables in `theme.css`, shared components), `api-client` (OpenAPI types),
  `live-stream` (WebSocket), `config`. A feature folder never imports another feature.
- Screens: `apps/web/src/features/*` and `apps/web/src/pages/*`; routes in `apps/web/src/app/router.tsx`.
- Runs on http://localhost:3000 (`make dev` or `make up`); the backend on http://localhost:8000.
- Commands: `make help`. Types from the backend: `make gen-types` (needs `BACKEND_REPO` in `.env`).
