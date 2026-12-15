# zlog

Small, dependency-free logging for Bun, Node.js 22+, and evergreen browsers. zlog ships as native
ESM with TypeScript declarations.

## Quick start

Run `bun pm pack` in this checkout, then install the resulting `.tgz` in your app with
`bun add /path/to/zlog-0.1.0.tgz`.

```js
import { createLogger } from 'zlog';

const log = createLogger();
log.info('Listening on port %d', 3000);
log.warn('Retrying', { attempt: 2 });
log.error(new Error('Connection lost'));
```

Create a logger once and reuse it. The default console reporter prefixes messages with icons
such as `ℹ`, `⚠`, and `✖`, using color where supported. `log()` is an alias for `info()`.

The default threshold is `info`. Levels increase from `trace` to `debug`, `info`, `warn`, and
`error`. Set `log.level` to a level name or to `silent`. Use `isEnabled()` to guard work you only
need for logging.

```js
log.level = 'debug';
if (log.isEnabled('debug')) {
    log.debug('Cache stats', collectCacheStats());
}
```

Console output uses the host’s format substitutions and object inspection. `trace()` and `debug()`
both use `console.debug()`, with distinct prefixes.

For a browser without a bundler, serve the installed files and map `zlog` to the URL for
`dist/index.js` in an [import map][map]. The reporter subpaths `zlog/console`, `zlog/fancy`, and
`zlog/json` map to `dist/console.js`, `dist/fancy.js`, and `dist/json.js`, respectively.

[map]: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap

## Child loggers

Use a child for a module name, request fields, or both.

```js
const api = log.child({ scope: 'api' });
const request = api.child({ scope: 'users', context: { requestId: 'r17' } });

request.info('Fetched %d users', 3);
```

This log starts with `ℹ [api:users]` in the console. Context is merged one level deep, with
child fields taking precedence. A level change applies throughout the logger family. Use
`createLogger()` to start an independent family.

## Reporters

Each reporter is a synchronous function. It receives a shared record with `level`, `timestamp` in
epoch milliseconds, `args`, `scope`, and `context`. Treat the record and arguments as read-only.
Pass an array to choose the outputs, or an empty array to disable output.

```js
import { createLogger } from 'zlog';
import { createConsoleReporter } from 'zlog/console';

const logger = createLogger({
    reporters: [createConsoleReporter(), storeAuditRecord],
    onReporterError(error, record) {
        console.error('Reporter failed for %s', record.level, error);
    },
});
```

Reporters run in array order. When one throws, zlog calls `onReporterError(error, record, reporter)`
if configured and continues delivery.

### Console themes

Set `console` on `createLogger()` to customize the built-in reporter. Use `prefix` to choose
`'icon'`, `'label'`, or `'both'`. For example, use `{ prefix: 'label', color: false }` for
plain labels in captured output.

```ts
import { createLogger } from 'zlog';

const log = createLogger({
    console: {
        prefix: 'both',
        theme: {
            info: { icon: '◆', color: 'blue' },
            success: { icon: '✓', color: '#34d399' },
            debug: { color: false },
        },
    },
});
log.success('Release published');
```

Each level inherits any omitted theme fields. Use an empty icon to hide it and `color: false`
to leave that level’s prefix uncolored. Named colors are `black`, `red`, `green`, `yellow`,
`blue`, `magenta`, `cyan`, `white`, and `gray`. Hex colors use the closest palette color in
terminals with limited color depth. `success()` has the same priority as `info()` and sends
`success` as the record's level.

For explicit reporters, pass the same options as the second argument to
`createConsoleReporter(target, options)` or `createFancyReporter(target, options)`. The former
defaults to labels and the latter to icons. Supplying `reporters` selects those outputs directly.

### Color and environment checks

Automatic color uses ANSI on terminal streams and CSS in the browser’s native console. Node
and Bun check stdout and stderr separately. Pipes and custom targets use plain prefixes in
automatic mode. `FORCE_COLOR=1` requests ANSI, and `FORCE_COLOR=0` turns automatic color off.
A reporter’s `color: true` or `color: false` overrides automatic detection. CI, tests, and a
nonempty `NO_COLOR` suppress zlog’s prefix colors even when color is forced.

Add environment checks to recognize your own CI or test runners:

```ts
const log = createLogger({
    console: {
        environment: {
            isCI: (env) => env.COMPANY_BUILD === '1',
            isTest: (env) => env.FIXTURE_RUN === '1',
        },
    },
});
```

These synchronous checks receive a read-only environment view. They run during reporter setup
when color is otherwise eligible. Returning `true` leaves the selected prefix uncolored.
The `CI=false` opt-out applies to the built-in CI check. zlog recognizes `NODE_ENV=test` and
`NODE_TEST_CONTEXT` as test runs.

### JSON output

```js
import { createLogger } from 'zlog';
import { createJsonReporter } from 'zlog/json';

const logger = createLogger({ reporters: [createJsonReporter()] });
logger.info('Job finished', { total: 5n });
```

The JSON reporter writes one record per line to `console.log`. An optional writer receives each
encoded record as a string without the trailing newline. Errors retain their message, stack, cause,
and enumerable fields where present. Bigints become decimal strings and circular references become
`"[Circular]"`.

## Examples

Run these standalone scripts from the repository root. Bun loads the TypeScript source directly.

| Example                                               | Run                                  |
| ----------------------------------------------------- | ------------------------------------ |
| [Console formatting](examples/basic.ts)               | `bun examples/basic.ts`              |
| [Levels and labels](examples/levels.ts)               | `bun examples/levels.ts`             |
| [Child scopes and context](examples/child-loggers.ts) | `bun examples/child-loggers.ts`      |
| [Custom reporters](examples/custom-reporters.ts)      | `bun examples/custom-reporters.ts`   |
| [Fancy console output](examples/fancy-reporter.ts)    | `bun examples/fancy-reporter.ts`     |
| [Custom console theme](examples/themed-console.ts)    | `bun examples/themed-console.ts`     |
| [Custom environment](examples/custom-environment.ts)  | `bun examples/custom-environment.ts` |
| [Structured JSON](examples/json-output.ts)            | `bun examples/json-output.ts`        |

## Development

Use a [Bun canary build] with `bun lint` and `bun build --dts`, or a release that supports both.
Bun type-checks the library, tests, benchmarks, and examples. It builds portable JavaScript and
TypeScript declarations into `dist/`. Install the development type packages with `bun install`.

[Bun canary build]: https://bun.com/docs/installation#canary-builds

```sh
bun check
bun lint
bun fmt --check
bun test
bun run build
```

Run `bun run verify` to run the checks, tests, and the 3 KiB gzip size check. Run `bun fmt` to apply
the project's four-space, 100-column formatting settings.

### Git hooks

`bun install` enables the pre-commit hook in a Git checkout and respects existing `core.hooksPath`
settings. If you installed with `--ignore-scripts`, run `bun run prepare` to enable the hook.

The hook fixes lint and formatting issues in staged files, then type-checks the working tree.
If a partially staged file needs a fix, Bun stops the commit so you can stage the intended changes.

## Benchmarks

Run `bun install --frozen-lockfile --ignore-scripts`, then `bun run benchmark` to compare the
built package on Node, Bun, and headless Chrome. Set `NODE_BINARY` or `CHROME_PATH`, or pass
`--node PATH` or `--chrome PATH`, to select a runtime binary. Use `--runtime node`, `--runtime bun`,
or `--runtime chrome` to run one target and `--output FILE_STEM` to keep a separate report.

The same libraries run on all three targets: zlog, Consola, Pino, loglevel, debug, LogTape, and
tslog. The suite measures filtered calls, console handoff, and JSON serialization with in-memory
sinks where supported. It verifies record delivery and reports the median duration across repeated
measurements.
[Results and methodology](benchmark/results.md) · [Raw samples](benchmark/results.json)
