# Repository Guidelines

## Project Structure

zlog is a dependency-free TypeScript logger for Node.js 22+, Bun, and evergreen browsers.
`src/index.ts` defines the logger and its public types. The `@suveshmoza/zlog/console`,
`@suveshmoza/zlog/fancy`, and `@suveshmoza/zlog/json` entry points live in `src/`. Shared console
formatting and color detection live alongside them. Unit tests live in `test/`, runnable examples
in `examples/`, and performance comparisons in `benchmark/`. `scripts/build.ts` generates ESM and
type declarations in `dist/`.

## Build, Test, and Development

Use the Bun version pinned in `package.json` and run commands from the repository root.

- `bun install --frozen-lockfile` installs development dependencies from `bun.lock`.
- `bun run build` generates the publishable files in `dist/`.
- `bun examples/basic.ts` runs a usage example directly from source.
- `bun test` runs the test suite. Use `bun test test/console.test.ts` for a focused run.
- `bun run verify` runs type checking, linting, formatting checks, tests, and the 3 KiB gzip
  budget check for the main entry point.
- `bun run benchmark` compares logging performance on Node.js, Bun, and headless Chrome. Use
  `--runtime bun` to select one runtime and `--output FILE_STEM` to write a separate report.

## Coding Style and Naming

Use strict TypeScript and native ESM. Run `bun fmt` for four-space indentation, 100-column wrapping,
single quotes, semicolons, and sorted imports. Run `bun lint` for lint checks. Use `kebab-case` for
multiword filenames such as `console-color.ts`. Use `camelCase` for functions, methods, variables,
and parameters, and `PascalCase` for classes, interfaces, and types.

## Testing Guidelines

Use `bun:test` and `node:assert/strict` in `test/<feature>.test.ts`. Name each test for the behavior
it verifies. Use a fake console target to assert reporter output and a subprocess for cases that
depend on environment variables. Coverage reports are optional (`bun test --coverage`).

## Commits and Pull Requests

Use Conventional Commits with a short, imperative subject, such as `feat: add usage examples`
or `fix(console): preserve argument formatting`. The scope is optional.

Keep each commit focused on one logical change, including its tests and docs. If independent
changes touch the same file, use `git add -p` to stage the relevant hunks. Split or edit a hunk
when it contains edits for multiple changes. Review `git diff --staged` before committing.

Summarize the change and how you verified it in the pull request. Link the relevant issue when
available and include sample output for changes to console formatting.
