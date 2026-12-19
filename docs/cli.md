# CLI logging

Import `createLogger` from `@suveshmoza/zlog/cli` for numeric thresholds and custom methods.
Ordinary loggers keep their existing string thresholds.
See [Migrate a CLI from consola](migrating-from-consola.md) for a working WXT configuration.

```ts
import { createLogger } from '@suveshmoza/zlog/cli';

const logger = createLogger({
    level: 2,
    types: {
        box: { level: 'info', label: 'BOX', color: 'cyan', stream: 'stdout' },
    },
});
logger.log('WXT'); // plain text
logger.box('hidden');
logger.level = 'info';
logger.child({ scope: 'build' }).box('ready');
```

The logger reads back its level as a number. Setting it on a child updates the whole family.
A type prints when its severity is at most the current level. Use `silent` to suppress all
output or `verbose` to allow every finite severity.

| Severity | Types                                       |
| -------- | ------------------------------------------- |
| 0        | fatal, error                                |
| 1        | warn                                        |
| 2        | log                                         |
| 3        | info (default), success, fail, start, ready |
| 4        | debug                                       |
| 5        | trace                                       |

The CLI exports the numeric mapping as `levels`. A custom type accepts a root logger event name or
a finite number. CLI reporters receive `type` (the method name), `severity` (the numeric value)
and the standard log record. The standard `level` field uses the built-in method or the custom
type's base event, falling back to `info` for numeric types. Pass an array of `reporters` to
replace console output, or a console `target` with `log` and `error` methods to redirect it.

Use `logger.start('Building')` and `logger.ready('Listening')` for lifecycle updates.
Both use `record.level === 'info'` by default. Check `record.type` for `'start'` or `'ready'`.

## Read the level from the environment

Pass `env: {}` to read `ZLOG_LEVEL` and `DEBUG` once at creation. Configure other names with
`env: { level: 'APP_LOG_LEVEL', debug: 'DEBUG', fallback: 'warn' }`. An explicit `level` wins.
Next come the named or numeric environment threshold, the debug flag and finally the fallback
(default `info`). Empty, `0` and `false` disable the debug flag. Child loggers share the result.

## Select output

The CLI defaults to `reporter: 'auto'`. CI and test environments get lowercase labels such as
`[success] Built extension`. Other environments get fancy output. Plain `log()` keeps its
unprefixed text. Disabling color alone keeps the chosen format.

Set `reporter` to `'basic'`, `'fancy'` or `'json'` to override detection. JSON emits a complete
record per line. A supplied `reporters` array replaces this selection, including an empty array.

## Structured messages

Pass a single plain object with a string `message` to a CLI method. Its optional `args`
supply format values and `additional` supplies lines after the message. JSON and custom
reporters receive the full object as `record.message`, including other fields such as a code.
Errors, variadic calls and ordinary objects still pass through as arguments.

```ts
logger.warn({
    message: 'Missing entrypoint',
    additional: ['Expected background.ts', 'Check your entrypoints directory'],
    code: 'WXT_MISSING',
});
```

## Errors

The CLI [formats errors and nested causes](errors.md) in text output. Use
`errors: { stack: false }` to hide all stack frames or `errors: { cwd: '/project' }` to
shorten paths. JSON and custom reporters still receive the original errors.

## Log once

`logger.warnOnce(...args)` and `logger.logOnce(...args)` remember each distinct argument
sequence separately. Objects match by identity. Calls filtered by the level do not count.
By default each logger has a separate cache. With `once: { scope: 'family' }` children and
their parent share a cache. Use `logger.resetOnce()` to clear it, for example at the end of a
build. Primitive keys stay in memory until reset or the logger is released.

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

The CLI uses [rich terminal formatting](terminal.md) for fancy output. Pass
`terminal: { timestamps: false }` to disable timestamps, or set `terminal.columns` for a
known width. Individual `/fancy` users can opt in with `terminal: {}`. Leaving it out keeps
the original native console formatting on that entry point.
