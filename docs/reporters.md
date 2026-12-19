# Filter a reporter

Use `filterReporter(reporter, predicate)` to choose which records reach one destination.
This logger prints every enabled message and writes a second copy of each warning as JSON.

```ts
import { createLogger } from '@suveshmoza/zlog';
import { createConsoleReporter } from '@suveshmoza/zlog/console';
import { createJsonReporter } from '@suveshmoza/zlog/json';
import { filterReporter } from '@suveshmoza/zlog/reporters';

const logger = createLogger({
    reporters: [
        createConsoleReporter(),
        filterReporter(createJsonReporter(), ({ level }) => level === 'warn'),
    ],
});

logger.info('Building extension');
logger.warn('Missing extension permission');
```

The logger applies its level threshold first. Each filter receives the original record,
including its arguments, scope and context. Returning `true` forwards that same record.
You can wrap a filtered reporter again. The outer predicate runs first.

List reporters in the order you want them to run. If a predicate or its reporter throws,
the logger calls `onReporterError` with the error, record and filtered reporter, then continues
with the next reporter.
