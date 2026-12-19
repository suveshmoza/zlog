# Changelog

## 0.2.0

### Breaking changes

- `log()` now omits the level prefix by default. JSON and custom reporters receive `'log'`
  as the level. Use `info()` to keep the previous prefix and record level.
- Update reporter filters and exhaustive level maps to handle `'log'`, `'fail'` and `'fatal'`.

### Logger and reporters

- Add a `log` threshold between `info` and `warn`.
- Report failed operations with `fail()` at the `info` threshold. Log fatal errors with
  `fatal()` at the `error` threshold without exiting the process.
- Import typed `LogLevels` string constants from `/levels`.
- Route console and fancy output to stdout or stderr by level. Use `filterReporter` from
  `/reporters` to select which records reach each destination.
- Use `formatError` from `/errors` to render nested causes, hide stack traces or shorten
  paths relative to a working directory.

### CLI logging

- Import `createLogger` from `/cli` for numeric thresholds, custom methods, `start()` and
  `ready()`, structured messages and optional environment-based configuration.
- Use basic output automatically in CI and tests, and fancy output elsewhere. Customize
  badges, spacing and highlighting, with Unicode fallback and opt-in timestamps.
- Use `createTerminalReporter` from `/cli` to add terminal formatting to a standard logger.
- Suppress duplicate messages with `warnOnce()` and `logOnce()`, reset them with `resetOnce()`,
  or summarize consecutive repeats with `throttle`.
- Use `pause()` and `resume()` around interactive prompts and `flush()` before exit.

## 0.1.2

- Lower the minimum Node.js version from 22 to 18.
- Filter disabled log calls faster and reduce memory use for child loggers.
- Reduce allocations when logging to the console, especially for repeated format strings.
- Speed up JSON logging for simple records while preserving support for errors, bigints, and cycles.

## 0.1.1

- Share console code across entry points and clean up old build chunks before packaging.
- Add the MIT license.

## 0.1.0

- zlog, a small, dependency-free logger
