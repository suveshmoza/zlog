# API reference

All entry points use named ESM exports. Import the standard logger from
`@suveshmoza/zlog`. Append a path below for optional features.
Use `/cli` for numeric levels, custom methods and interactive prompts.

| Entry point  | Exports                                                                                 |
| ------------ | --------------------------------------------------------------------------------------- |
| Root         | [`createLogger`](#standard-logger)                                                      |
| `/levels`    | [`LogLevels`](#loglevels)                                                               |
| `/console`   | [`createConsoleReporter`](#console-reporters)                                           |
| `/fancy`     | [`createFancyReporter`](#console-reporters)                                             |
| `/json`      | [`createJsonReporter`](#json-reporter)                                                  |
| `/reporters` | [`filterReporter`](#filterreporter)                                                     |
| `/errors`    | [`formatError`](#formaterror)                                                           |
| `/cli`       | [`createLogger`, `levels`](#cli-logger), [`createTerminalReporter`](#terminal-reporter) |

## Standard logger

`createLogger(options?: LoggerOptions): Logger`

```ts
import { createLogger } from '@suveshmoza/zlog';

const logger = createLogger({ level: 'warn' });
logger.warn('Retrying in %d seconds', 3);
```

| Option            | Behavior                                                                                                       |
| ----------------- | -------------------------------------------------------------------------------------------------------------- |
| `level`           | Starts at `'info'`. Accepts a [threshold](./levels.md) or `'silent'`.                                          |
| `console`         | [Console options](#console-reporters) for the default reporter. Defaults to icon prefixes and automatic color. |
| `reporters`       | Replaces the default reporter. The logger copies the array at creation. An empty array disables output.        |
| `onReporterError` | Called with `(error, record, reporter)` if a reporter throws. Remaining reporters still run.                   |

### Logger methods

| Member                                              | Behavior                                                                                                                                                                            |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `level`                                             | Read or set the `LogThreshold` shared by the logger and all its children.                                                                                                           |
| `isEnabled(level)`                                  | Returns `true` if the `LogLevel` passes the threshold and at least one reporter exists. Individual reporter filters run later.                                                      |
| `child(options?)`                                   | Returns a [child logger](./children.md). `ChildOptions` accepts a string `scope` and a `context` object. Nested scopes join with `:`. Child fields override matching parent fields. |
| `trace()`, `debug()`, `info()`, `warn()`, `error()` | Log at the named level.                                                                                                                                                             |
| `success()`, `fail()`                               | Report an operation's outcome at the `info` threshold.                                                                                                                              |
| `log()`                                             | Print plain output without a default level prefix.                                                                                                                                  |
| `fatal()`                                           | Log at the `error` threshold. The caller decides whether to exit.                                                                                                                   |

All logging methods accept any number of arguments and return `void`.

### LogLevels

`LogLevels` is a frozen object of string constants. Its keys match its values, so
`LogLevels.warn` is `'warn'`. The type `LogLevel` covers the nine logging methods.
`LogThreshold` accepts `trace`, `debug`, `info`, `log`, `warn`, `error` and `silent`.

## Reporters

A `Reporter` is a function of type `(record: LogRecord) => void`. The logger calls reporters
synchronously in array order. The root package exports both types.

| `LogRecord` field | Value                                                                        |
| ----------------- | ---------------------------------------------------------------------------- |
| `level`           | The event name, including distinct values for `success`, `fail` and `fatal`. |
| `timestamp`       | Milliseconds since the Unix epoch.                                           |
| `args`            | The arguments as a read-only array.                                          |
| `scope`           | A string such as `'api:users'`, or `undefined`.                              |
| `context`         | The child's merged fields as a read-only `LogContext`, or `undefined`.       |

### Console reporters

`createConsoleReporter(target?, options?): Reporter` defaults to labels such as `[INFO]`.
`createFancyReporter(target?, options?): Reporter` defaults to icons such as `ℹ`.

Both use the global console by default. A custom `ConsoleTarget` can implement `debug`,
`info`, `log`, `warn` and `error`. Missing methods fall back to `log`.

| `ConsoleReporterOptions` field | Values                                                                                                                                                                              |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prefix`                       | A `ConsolePrefix` of `'icon'`, `'label'` or `'both'`.                                                                                                                               |
| `color`                        | `'auto'` by default. Use `false` to disable color or `true` to request it. CI, test and `NO_COLOR` checks still apply.                                                              |
| `theme`                        | A `ConsoleTheme` keyed by level. Each `ConsoleLevelTheme` can set a plain-text `icon` and a `color` or `false`.                                                                     |
| `environment`                  | A `ConsoleEnvironment` with optional `isCI` and `isTest` callbacks. Each `ConsoleEnvironmentCheck` receives read-only environment variables and can return `true` to disable color. |

`ConsoleColor` accepts `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white`,
`gray` or a six-digit hex color such as `#247cce`.

Both factories accept `RoutedConsoleReporterOptions`, which adds [`streams`](./routing.md)
to the options above. It maps levels to `'stdout'` or `'stderr'`. By default `warn`, `error`
and `fatal` go to stderr. All other levels go to stdout.

### JSON reporter

`createJsonReporter(write?): Reporter` passes a single JSON string to `write(line)`
per record. It defaults to `console.log`. See [JSON output](./json.md) for the wire format.

### filterReporter

`filterReporter(reporter, predicate): Reporter` passes the original record to the wrapped
reporter when `predicate(record)` returns `true`. See [Filter a reporter](./reporters.md).

## formatError

`formatError(error: Error, options?: ErrorFormatOptions): string` renders an error and
its causes as text. The defaults show stacks (`stack: true`), use four-space indentation
(`basic: false`) and shorten paths relative to the working directory (`cwd`).
See [Format errors](./errors.md).

## CLI logger

`createLogger(options?: CliOptions): CliLogger` from `@suveshmoza/zlog/cli` adds
custom methods and output controls. Import it under an alias when using both loggers.

```ts
import { createLogger as createCliLogger, levels } from '@suveshmoza/zlog/cli';

const cli = createCliLogger({ level: levels.info, reporter: 'basic' });
cli.start('Building');
cli.ready('Build complete');
```

### CLI options

| Option              | Behavior                                                                                                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `level`             | Accepts a `CliThreshold` (a number or a key of `levels`). Defaults to `'info'` (3). The getter returns a number.                                                                               |
| `env`               | Omit to skip environment thresholds. Pass `{}` to check `ZLOG_LEVEL` and `DEBUG` once. Set `level`, `debug` and `fallback` inside `env` to customize them. An explicit top-level `level` wins. |
| `types`             | Maps method names to `CliType` definitions. Each needs a `level` (a `LogLevel` or finite number) and can specify `icon`, `label`, `color` and `stream`.                                        |
| `reporter`          | A `CliOutput` of `'auto'` (default), `'basic'`, `'fancy'` or `'json'`. Automatic selection uses basic output in CI and tests, fancy elsewhere.                                                 |
| `target`            | Defaults to the global console. Text output uses `log` and `error`. JSON uses `log`.                                                                                                           |
| `color`, `terminal` | Configure [fancy terminal output](#terminal-reporter). Color defaults to `'auto'`.                                                                                                             |
| `errors`            | Set `stack` or `cwd` for text output.                                                                                                                                                          |
| `reporters`         | An array of `CliReporter` functions replaces the built-in output selection.                                                                                                                    |
| `onReporterError`   | Receives `(error, record, reporter)` if a reporter throws.                                                                                                                                     |
| `once`              | Set `scope` to `'logger'` (default) or `'family'` to share the cache with children.                                                                                                            |
| `throttle`          | Off by default. Set `limit` (a positive integer) and `interval` (milliseconds) to summarize consecutive repeats.                                                                               |

The frozen `levels` object maps names to severities. A method passes the threshold when
its severity is at most the current level. See [CLI logging](./cli.md) for the numeric scale.

### CLI methods and records

The CLI supports the [standard methods](#logger-methods) plus custom types.
Pass ordinary arguments or a single `CliMessage` object with a string `message`,
optional `args`, optional `additional` lines and any extra fields.

| Method                    | Behavior                                                                                     |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| `start()`, `ready()`      | Report lifecycle events at the `info` threshold by default.                                  |
| `logOnce()`, `warnOnce()` | Emit each distinct argument sequence once per method and cache.                              |
| `resetOnce()`             | Clear the active cache.                                                                      |
| `pause()`, `resume()`     | Queue output for the whole logger family, then deliver it in order.                          |
| `flush()`                 | Deliver pending repeat summaries and queued records immediately, preserving the pause state. |

A `CliReporter` receives a `CliRecord`. It extends `LogRecord` with `type` (method name),
`severity` (number) and the original `message` object for structured calls.

### Terminal reporter

`createTerminalReporter(target?, options?: TerminalReporterOptions): Reporter` from
`/cli` brings [terminal formatting](./terminal.md) to a standard logger. It accepts
`color`, `environment`, `streams`, `errors` and `terminal`.

| `TerminalOptions` field | Default                                                                                                         |
| ----------------------- | --------------------------------------------------------------------------------------------------------------- |
| `timestamps`            | `false`. Enable to show the local time when the width is known.                                                 |
| `columns`               | Destination stream width. Zero hides timestamps.                                                                |
| `unicode`               | Detected from the terminal and locale.                                                                          |
| `spacing`               | One space between prefix and message.                                                                           |
| `theme`                 | Built-in styles. Override `icon`, `label` and `color` per type. CLI colors accept the named palette or `false`. |
