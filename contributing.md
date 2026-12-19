# Contributing to zlog

## Set up

This project uses `bun>=v1.4.5`. For the full development checks, use a build that supports
`bun lint` and `bun build --dts`, such as the Bun v1.5.0 canary.

From the repository root, run `bun install --frozen-lockfile`.

The install enables the pre-commit hook when Git has no hook path configured. If you used
`--ignore-scripts`, run `bun run prepare` to enable it. The hook lints and formats staged files
and type-checks the project.

## Make and verify a change

- Edit the library in `src/`. Update the docs or runnable scripts in `examples/` when usage changes.
- Use strict TypeScript and native ESM. Use `kebab-case` for multiword filenames. Run `bun fmt` to apply the
  repository's formatting rules.
- Add regression coverage in `test/<feature>.test.ts` when behavior changes. Use `bun:test` and
  `node:assert/strict`, and name tests for the behavior they verify.

Run `bun test test/console.test.ts` for a focused check. Before opening a pull request, run
`bun run verify` for type checking, lint, formatting, tests, and the build.

After building, run `node scripts/check-node.mjs` to check the public package entry points.
CI runs this check on Node.js 18.0.0, the minimum supported version.

For performance changes, use the reproduction commands in the [benchmark guide](benchmark/results.md).
The Node.js benchmarks require Node.js 22+ because they also run `tslog`.

## Work on the documentation site

The site in `docs/` uses VitePress 2 with its own package and lockfile. Use Node.js 22.12+
and Bun 1.4.5. Run these commands from the repository root.

```sh
bun install --cwd docs --frozen-lockfile --ignore-scripts
bun run --cwd docs dev
```

Edit Markdown in `docs/` and update the navigation in `docs/.vitepress/config.ts` when
adding a page. The homepage demo imports the logger directly from `src/`.

Run `bun run --cwd docs build` to check links and write the static site to
`docs/.vitepress/dist/`. Preview that build with `bun run --cwd docs preview`.
For hosting under a subpath, set the base when building, for example
`DOCS_BASE=/zlog/ bun run --cwd docs build`.

## Commits and pull requests

Use Conventional Commits, such as `fix(console): preserve format substitutions`. Keep each commit
focused on one logical change. Use `git add -p` when unrelated changes touch the same file, then
review `git diff --staged`.

In the pull request, explain the problem, the change, and how you verified it. Link any related
issue and include sample output if the change affects console formatting.
