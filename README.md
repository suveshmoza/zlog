![zlog logo](./assets/zlog-logo.png)

# zlog

A small, dependency-free logger for Bun, Node.js 18+, and evergreen browsers. `ESM only`.

```sh
npm install @suveshmoza/zlog
```

```js
import { createLogger } from '@suveshmoza/zlog';

const log = createLogger();
log.info('Listening on port %d', 3000);

const request = log.child({ scope: 'http', context: { requestId: 'r17' } });
request.warn('Retrying request');
```

See [CLI logging](docs/cli.md) for numeric levels, custom log types and per-type output.
The [consola migration guide](docs/migrating-from-consola.md)
shows how to preserve WXT’s levels, output streams and CI labels.

## Log levels

A threshold includes its own row and every row below it. Set `log.level = 'silent'` to disable logging.

| Threshold        | Methods                         |
| ---------------- | ------------------------------- |
| `trace`          | `trace()`                       |
| `debug`          | `debug()`                       |
| `info` (default) | `info()`, `success()`, `fail()` |
| `log`            | `log()`                         |
| `warn`           | `warn()`                        |
| `error`          | `error()`, `fatal()`            |

Use `log()` for plain output, `fail()` for a failed operation and `error()` or `fatal()` for
diagnostics. `fatal()` leaves process exit decisions to the caller.

**Migrating from 0.1.x** — `log()` now prints without a level prefix. Use `info()` to retain
the old output. JSON and custom reporters receive `'log'` as the level for plain messages.
Update filters and exhaustive level maps to handle `'log'`, `'fail'` and `'fatal'`.

`createLogger({ console: { prefix: 'label' } })` adds labels like `[INFO]` to console messages.

Import typed string constants separately if you prefer them to literal names.

```ts
import { createLogger } from '@suveshmoza/zlog';
import { LogLevels } from '@suveshmoza/zlog/levels';

const logger = createLogger({ level: LogLevels.info });
logger.isEnabled(LogLevels.success); // true
logger.level = LogLevels.silent;
```

A reporter is a function that receives each emitted log record. For example,
`createLogger({ reporters: [(record) => console.log(...record.args)] })` prints the original arguments.
[Filter a reporter](docs/reporters.md) to send only matching records to one destination.

[Console routing](docs/routing.md) | [Runnable examples | Benchmarks](examples/) | [Contributing](contributing.md)
