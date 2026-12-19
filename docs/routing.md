# Route console output by log type

The console and fancy reporters send `warn()`, `error()` and `fatal()` to stderr by default.
Other messages, including `log()` and `fail()`, go to stdout.
Pass `streams` to either reporter to change where a type goes without changing its
threshold, label, icon, or color theme.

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
destination stream. Child loggers share the same routes.

Routing uses console methods, so it also works with browser consoles and custom targets.
Messages that change streams use `log` for stdout and `error` for stderr.
Other messages keep their original method. If a method is missing, the reporter falls
back to the target's `log` method.
