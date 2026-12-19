# Migrate a CLI from consola

For plain console output, import `createLogger` from `@suveshmoza/zlog`. For a CLI that accepts
numeric log levels, switch to `@suveshmoza/zlog/cli`. Both imports come from the same package.

## Start with the CLI defaults

Replace the consola instance with a logger and keep the environment variable your scripts use.

```ts
import { createLogger } from '@suveshmoza/zlog/cli';

const logger = createLogger({
    env: { level: 'CONSOLA_LEVEL' },
    throttle: { interval: 1000, limit: 6 },
});

logger.log('WXT 0.21.5');
logger.info('Building %s', 'chrome-mv3');
logger.success('Built extension');
```

Run the [example](../examples/cli.ts) from the zlog checkout. In CI, the banner stays plain
and subsequent lines carry labels.

```sh
CI=true CONSOLA_LEVEL=3 bun examples/cli.ts
```

```text
WXT 0.21.5
[info] Building chrome-mv3
[success] Built extension
```

At `CONSOLA_LEVEL=2` only the banner appears. Outside CI and tests the default reporter uses
[terminal formatting](terminal.md). Set `reporter` to `'basic'`, `'fancy'` or `'json'` to force a
format. A custom `reporters` array replaces that choice.

## Map levels and streams

`logger.level` reads back as a number. Set it to a number or a built-in name. A threshold
includes its own row and every row above it. Setting the level on a child also updates its parent.

|      Threshold | Additional methods                                        | Destination |
| -------------: | --------------------------------------------------------- | ----------- |
|  `silent` (−∞) | None                                                      | —           |
|              0 | `error`, `fatal`                                          | stderr      |
|              1 | `warn`                                                    | stderr      |
|              2 | `log`                                                     | stdout      |
|              3 | `info`, `success`, `fail`, `start`, `ready`, custom `box` | stdout      |
|              4 | `debug`                                                   | stdout      |
|              5 | `trace`                                                   | stdout      |
| `verbose` (+∞) | All custom levels                                         | Per type    |

Use `logger.fail('Command failed after 245 ms')` for the status line and
`logger.error(error)` for the diagnostic. At level 2 the diagnostic still reaches stderr.
The [error formatter](errors.md) shows relative paths and follows nested causes.
`fatal()` leaves the exit code to the caller.

## Keep WXT’s existing CI output

WXT labels even plain messages in CI. Its tests also capture writes directly on each process
stream. This Node.js example keeps those choices in the application. The order of `logLevels`
preserves the order shown by `--help`. The custom `box` method adds a label at info severity.
Use `logLevels.box` (3) when setting the threshold for that custom name.

<!-- Keep the sample in the form tested in WXT. -->
<!-- prettier-ignore -->
```ts
import { format } from 'node:util';
import { createLogger, levels } from '@suveshmoza/zlog/cli';
import { formatError } from '@suveshmoza/zlog/errors';

const { ready, start, debug, trace, verbose, ...base } = levels;
export const logLevels = { ...base, ready, start, box: levels.info, debug, trace, verbose };

export function createDefaultLogger() {
  const { NODE_ENV, TEST, CI, GITHUB_ACTIONS } = process.env;
  const test = NODE_ENV === 'test' || (!!TEST && TEST !== 'false');
  const basic = test || (!!CI && CI !== 'false') || !!GITHUB_ACTIONS;
  return createLogger({
    env: { level: 'CONSOLA_LEVEL', fallback: test ? 'warn' : 'info' },
    types: { box: { level: 'info' } },
    throttle: { interval: 1000, limit: 6 },
    reporter: 'fancy',
    terminal: { theme: { fail: { icon: '✖' }, debug: { icon: '⚙', color: 'gray' } } },
    target: process.stdout.isTTY || process.stderr.isTTY ? console : {
      log: (line) => process.stdout.write(line + '\n'),
      error: (line) => process.stderr.write(line + '\n'),
    },
    ...(basic && { reporters: [({ type, args, message }) => {
      const values = args.map(arg => arg instanceof Error ? formatError(arg, { basic: true }) : arg);
      const extra = message?.additional;
      if (extra) values.push('\n' + (typeof extra === 'string' ? extra : extra.join('\n')));
      const text = format(...values);
      const stream = ['warn', 'error', 'fatal'].includes(type) ? process.stderr : process.stdout;
      stream.write(`[${type}]${text ? ' ' + text : ''}\n`);
    }] }),
  });
}
export const defaultLogger = createDefaultLogger();
```

This replaces the default logger and its reporter. Keep the framework’s wrapper for user-supplied
loggers. When either stream is a terminal, the native console lets zlog detect color separately for
stdout and stderr. Projects that accept plain banners in CI can use the shorter example above.

## Check behavior before switching

- An explicit level takes priority over `CONSOLA_LEVEL`, then `DEBUG`, then the fallback.
  The CLI accepts numeric values and built-in names. Empty, `0` and `false` disable `DEBUG`.
- `log()` prints plain output by default, including in the root logger. Use `info()` for the
  old zlog info prefix. JSON records distinguish `log`, `info`, `fail` and `fatal`.
- For a structured message, pass one object with a string `message`, optional `args` and
  `additional` lines. For an argument list alone, use `logger.info(...args)`.
- The example prints the first six consecutive matches immediately. A different message or
  one second of quiet flushes the rest. Object arguments match by identity. Call
  `logger.flush()` before a forced exit.
- Use [CLI methods](cli.md) such as `warnOnce()`, `resetOnce()`, `pause()` and `resume()`
  for repeated warnings and prompts.
