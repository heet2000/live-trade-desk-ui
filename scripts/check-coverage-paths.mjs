// Fails when a coverage report names its files in a way diff-cover cannot match with the Git diff.
// diff-cover compares the `SF:` paths of lcov.info with paths from the repository root (apps/…, packages/…);
// with paths like `src/…` it finds "No lines with coverage information in this diff" and passes, measuring
// nothing. Run after `make test-coverage`: node scripts/check-coverage-paths.mjs
import { existsSync, globSync, readFileSync } from 'node:fs'

const reports = globSync('{apps,packages}/*/coverage/lcov.info')
if (!reports.length) {
  console.error('No coverage reports found: run `make test-coverage` first.')
  process.exit(1)
}
let bad = 0
for (const report of reports) {
  const files = readFileSync(report, 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('SF:'))
    .map((line) => line.slice(3))
  const wrong = files.filter((file) => !/^(apps|packages)\//.test(file) || !existsSync(file))
  if (!files.length || wrong.length) {
    bad++
    console.error(
      `${report}: ${String(wrong.length)} of ${String(files.length)} paths are not repo paths, e.g. ${wrong[0] ?? '(none)'}`,
    )
  } else console.log(`${report}: ${String(files.length)} files, all named from the repository root`)
}
process.exit(bad ? 1 : 0)
