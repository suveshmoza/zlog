# CLI logging

Use `createLogger` from `@suveshmoza/zlog/cli` for custom methods, numeric thresholds and
terminal output. The [standard logger](getting-started.md) uses string thresholds.

## Add a custom method

Define a method in `types`. Here, `box()` has severity `3`, the same as `info()`. The
first `box()` call is hidden because the logger starts at level `2`.

```ts
import { createLogger } from '@suveshmoza/zlog/cli';

const logger = createLogger({
    reporter: 'fancy',
    level: 2,
    types: {
        box: { level: 'info', label: 'BOX', color: 'cyan', stream: 'stdout' },
    },
});

logger.log('Building assets');
logger.box('hidden');
logger.level = 'info';
logger.child({ scope: 'build' }).box('ready');
```

```text
Building assets
BOX [build] ready
```

For lifecycle updates, `logger.start('Building')` and `logger.ready('Listening')` already
have distinct icons and record types. Both use the `info` threshold.

## Choose a threshold

A method emits when its severity is at most the current threshold. You can assign a name or
number to `logger.level`. Reading it returns a number. Changing it on a [child](children.md)
updates the whole family.

| Severity | Methods                                     |
| -------- | ------------------------------------------- |
| 0        | fatal, error                                |
| 1        | warn                                        |
| 2        | log                                         |
| 3        | info (default), success, fail, start, ready |
| 4        | debug                                       |
| 5        | trace                                       |

Use `silent` to suppress all output or `verbose` to allow every finite severity.
Import `levels` from `@suveshmoza/zlog/cli` for the numeric mapping.

A custom type accepts a [standard log method](levels.md) or a finite number as its
`level`. CLI reporters receive the method name in `record.type` and its numeric value
in `record.severity`. For a custom method, `record.level` holds the base method name
or `info` for a numeric level.

## Read the level from the environment

Pass `env: {}` to read `ZLOG_LEVEL` and `DEBUG` once at creation. To use your own variable
names and fallback, configure `env` on the logger.

```ts
import { createLogger } from '@suveshmoza/zlog/cli';

const logger = createLogger({
    env: { level: 'APP_LOG_LEVEL', debug: 'DEBUG', fallback: 'warn' },
});

logger.debug('Loaded configuration');
```

An explicit `level` wins. Next come the named or numeric environment threshold, the debug
flag and finally the fallback (default `info`). An empty string, `0` and `false` disable
the debug flag. Children share the result.

## Select output

| `reporter`         | Behavior                                                              |
| ------------------ | --------------------------------------------------------------------- |
| `'auto'` (default) | Selects basic output in CI and tests, fancy output elsewhere.         |
| `'basic'`          | Prints method names in brackets, such as `[success] Built assets`.    |
| `'fancy'`          | Uses icons, diagnostic badges and [terminal formatting](terminal.md). |
| `'json'`           | Writes one [JSON record](json.md) per line through `target.log`.      |

In both text formats, `log()` omits the level prefix. Disabling color keeps the chosen format.
Pass a `target` with `log` and `error` methods to redirect text output, or set the
[stream for a specific method](routing.md#route-cli-messages).

A `reporters` array replaces the built-in output. An empty array disables all delivery.
See [reporters](reporters.md) to send records to multiple destinations.

## Structured messages

Pass one plain object with a string `message` to a CLI method. Use `args` for format
values and `additional` for one or more lines after the message.

```ts
import { createLogger } from '@suveshmoza/zlog/cli';

const logger = createLogger({ reporter: 'basic' });

logger.warn({
    message: 'Missing %s',
    args: ['source map'],
    additional: ['Expected app.js.map', 'Check the output directory'],
    code: 'SOURCE_MAP_MISSING',
});
```

```text
[warn] Missing source map
Expected app.js.map
Check the output directory
```

JSON and custom reporters receive the full object as `record.message`, including `code`.
Errors, calls with multiple arguments and objects without a string `message` pass through
as ordinary arguments.

## Errors

The CLI [formats errors and nested causes](errors.md) in text output. Use
`errors: { stack: false }` to hide all stack frames or `errors: { cwd: '/project' }` to
shorten paths. JSON and custom reporters still receive the original errors.

## Log once

Use `warnOnce()` or `logOnce()` to print a warning or message once per distinct sequence of
arguments. The two methods keep separate histories. Objects match by identity. Calls
filtered by the level do not count.

```ts
import { createLogger } from '@suveshmoza/zlog/cli';

const logger = createLogger({ once: { scope: 'family' } });

logger.warnOnce('Using default config');
logger.child({ scope: 'build' }).warnOnce('Using default config'); // Skipped
logger.resetOnce();
logger.warnOnce('Using default config'); // Printed again
```

Each logger has its own cache by default. With `once: { scope: 'family' }` children and
their parent share a cache. Primitive keys stay in memory until you call `resetOnce()` or
release the logger.

## Suppress repeated messages

Set `throttle: { interval: 1000, limit: 6 }` to print the first six consecutive matches.
The next different record or a second of quiet prints one summary. A single hidden record
prints unchanged. For multiple hidden records, the count includes only suppressed calls.
For example, 18 calls produce six lines and one summary ending in `(repeated 12 times)`.

A run matches the type, scope, context and ordered arguments. Objects and structured
messages match by identity. Filtered calls do not interrupt a run. Only a pending summary
uses a timer.

## Pause for a prompt

Call `logger.pause()` before an interactive prompt and `logger.resume()` in a `finally`
block. These calls affect the whole logger family. Pending repeat summaries and new messages
stay in memory until delivery. Keep pauses short. Resuming drains the queue in order.

Call `logger.flush()` before exiting to deliver pending summaries and queued output immediately.
A flush during a pause keeps subsequent messages paused. Repeated flushes do not replay messages.

## Terminal formatting

Timestamps are off by default. Set `terminal: { timestamps: true }` to show local time
when the output width is known. See [terminal formatting](terminal.md) to adjust spacing,
customize icons or use the terminal reporter with a standard logger.
