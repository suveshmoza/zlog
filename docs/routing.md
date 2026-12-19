# Console routing

Use `createConsoleReporter` for labels or `createFancyReporter` for icons.
Both [reporters](reporters.md) choose the same console methods and output streams by default.

| Logger methods                  | Console method | Stream in Node.js and Bun |
| ------------------------------- | -------------- | ------------------------- |
| `trace()`, `debug()`            | `debug`        | stdout                    |
| `info()`, `success()`, `fail()` | `info`         | stdout                    |
| `log()`                         | `log`          | stdout                    |
| `warn()`                        | `warn`         | stderr                    |
| `error()`, `fatal()`            | `error`        | stderr                    |

## Override a stream

Pass `streams` to either reporter to change the destination of individual methods.
The [threshold](levels.md), label, icon and color theme stay the same.

```ts
import { createLogger } from '@suveshmoza/zlog';
import { createConsoleReporter } from '@suveshmoza/zlog/console';

const logger = createLogger({
    reporters: [
        createConsoleReporter(undefined, {
            streams: { info: 'stderr', warn: 'stdout' },
        }),
    ],
});

logger.info('Building'); // stderr
logger.warn('Skipped a file'); // stdout
```

Each reporter reads the routes once when you create it. Color detection uses the
destination stream. [Child loggers](children.md) share the same routes.

## Use a custom target

Pass a console-like object as the first argument to the reporter. A message that changes
streams uses `log` for stdout or `error` for stderr. Other messages keep their original
console method. If the method is missing, the reporter falls back to the target's `log`
method. These rules also apply in browsers.

## Route CLI messages

For [CLI logging](cli.md), set `stream` on a type. Text reporters send stdout to
`target.log` and stderr to `target.error`, falling back to `target.log` if necessary.
This example keeps progress messages off stdout so another process can read the result.

```ts
import { createLogger } from '@suveshmoza/zlog/cli';

const logger = createLogger({
    reporter: 'basic',
    types: { progress: { level: 'info', stream: 'stderr' } },
});

logger.progress('Building'); // stderr
logger.log('dist/app.js'); // stdout
```

The CLI's [JSON reporter](json.md) sends every record to `target.log`.
