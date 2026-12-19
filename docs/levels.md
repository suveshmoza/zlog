# Log levels

The standard logger uses a string threshold to decide which messages reach your
reporters. Set `level` when you create the logger or change it while your application runs.

```ts
import { createLogger } from '@suveshmoza/zlog';

const logger = createLogger({ level: 'warn' });
logger.info('Starting upload'); // Hidden
logger.warn('Retrying upload'); // Visible

logger.level = 'debug';
logger.debug('Attempt %d', 2); // Visible
```

## Choose a threshold

Each threshold enables the methods in its row and every row below it.
For example, `warn` enables `warn()`, `error()` and `fatal()`.
Set `logger.level = 'silent'` to disable every method.

| Threshold        | Methods                         |
| ---------------- | ------------------------------- |
| `trace`          | `trace()`                       |
| `debug`          | `debug()`                       |
| `info` (default) | `info()`, `success()`, `fail()` |
| `log`            | `log()`                         |
| `warn`           | `warn()`                        |
| `error`          | `error()`, `fatal()`            |

Use `log()` for plain output without a level prefix. Use `fail()` to report a failed
operation and `error()` for a diagnostic that should still appear at the `error` threshold.
Calling `fatal()` leaves the decision to exit to your application.

`success`, `fail` and `fatal` are event names. Setting any of them as a threshold
on the standard logger throws a `RangeError`. The [CLI logger](./cli.md) also supports
numeric thresholds and custom types.

## Skip expensive arguments

JavaScript evaluates arguments before calling a log method. Check `isEnabled()`
before doing work only needed for logging.

```ts
import { createLogger } from '@suveshmoza/zlog';

const logger = createLogger();
const jobs = new Set(['upload', 'resize', 'index']);

if (logger.isEnabled('debug')) {
    logger.debug('Queued jobs', [...jobs].sort());
}
```

Pass a method name to `isEnabled()`. It checks the shared threshold and whether the
logger has any reporters. Individual [reporter filters](./reporters.md) run later.

## Use typed constants

The `/levels` entry point exports string constants for thresholds and events.

```ts
import { createLogger } from '@suveshmoza/zlog';
import { LogLevels } from '@suveshmoza/zlog/levels';

const logger = createLogger({ level: LogLevels.info });
logger.isEnabled(LogLevels.success); // true
logger.level = LogLevels.silent;
logger.isEnabled(LogLevels.error); // false
```
