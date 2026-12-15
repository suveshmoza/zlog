<p align="center">
    <img src="./assets/zlog-logo.png" alt="zlog logo" width="300" />
</p>

<h1 align="center">zlog</h1>

A small, dependency-free logger for Bun, Node.js 22+, and evergreen browsers. Ships as native ESM
with TypeScript declarations.

## Quick start

```sh
npm install @suveshmoza/zlog
```

```js
import { createLogger } from '@suveshmoza/zlog';

const log = createLogger();
log.info('Listening on port %d', 3000);

const request = log.child({ scope: 'http', context: { requestId: 'r17' } });
request.warn('Retrying request', { attempt: 2 });
```

## Levels and context

The default threshold is `info`. Set `level` in `createLogger({ level: 'debug' })` or assign
`log.level` at runtime. Thresholds are `trace`, `debug`, `info`, `warn`, and `error`. Use `silent`
to disable logging. `success()` has the same priority as `info()`, and `log()` is an alias for `info()`.
Use `log.isEnabled('debug')` before computing expensive debug arguments.

Child loggers share the parent's level and reporters. Nested scopes join with `:`, and child
context overrides matching parent fields.

## Reporters

zlog writes to the native console by default. Use `console` options to customize the prefix,
color, or theme. For plain labels, pass `{ console: { prefix: 'label', color: false } }` to
`createLogger()`.

Pass `reporters` to choose the output. Use `createConsoleReporter()` from `@suveshmoza/zlog/console`
for labels, `createFancyReporter()` from `@suveshmoza/zlog/fancy` for icons, or `createJsonReporter()`
from `@suveshmoza/zlog/json` for one JSON record per line.

```js
import { createLogger } from '@suveshmoza/zlog';
import { createJsonReporter } from '@suveshmoza/zlog/json';

const log = createLogger({ reporters: [createJsonReporter()] });
log.info('Job finished', { jobId: 'j17' });
```

A custom reporter receives a read-only record with `level`, `timestamp`, `args`, `scope`, and
`context`. See runnable examples of custom reporters, console themes, and environment checks.
[Examples](examples/)

For browsers without a bundler, map `@suveshmoza/zlog` to the served `dist/index.js` and each reporter
subpath to its matching file in `dist/`. [Import maps](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap)

## Development

Use a Bun build with `bun lint` and `bun build --dts` support.

```sh
bun install
bun run verify
```

`bun install` sets up the pre-commit hook when the checkout has no hook path configured. If you
skip install scripts, run `bun run prepare`. `bun run verify` checks types, lint, formatting, tests,
and package size.

Try `bun examples/basic.ts` from the repo root. For performance comparisons and reproduction
commands, see the [benchmark results](benchmark/results.md).

[Contributing guide](contributing.md)
