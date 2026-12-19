# Reporters

A reporter is a function that receives each enabled log record. Use a reporter to send
logs to a console, a file writer or your own application code.

## Choose a reporter

The standard logger uses an icon prefix by default. Passing `reporters` replaces the
default. Include a console reporter if you also want to keep console output.

Import the reporter from the corresponding subpath of `@suveshmoza/zlog`.

| Function                   | Subpath    | Output                                                  |
| -------------------------- | ---------- | ------------------------------------------------------- |
| `createConsoleReporter()`  | `/console` | [Console labels](routing.md)                            |
| `createFancyReporter()`    | `/fancy`   | Console icons                                           |
| `createJsonReporter()`     | `/json`    | One [JSON record](json.md) per line                     |
| `createTerminalReporter()` | `/cli`     | [Terminal styling](terminal.md) and optional timestamps |

## Filter a reporter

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

logger.info('Building assets');
logger.warn('Missing source map');
```

The logger applies its [level threshold](levels.md) first. Each filter receives the
original record, including its arguments, scope and context. Returning `true` forwards
that same record. You can wrap a filtered reporter again. The outer predicate runs first.

## Write a custom reporter

For example, a test can collect records without printing to the console.

```ts
import { createLogger, type LogRecord } from '@suveshmoza/zlog';

const records: LogRecord[] = [];
const logger = createLogger({
    reporters: [(record) => records.push(record)],
});

logger.child({ scope: 'build' }).info('Wrote %d files', 3);

console.log(records[0]?.scope); // build
console.log(records[0]?.args); // ['Wrote %d files', 3]
```

Reporters run in array order. If a reporter or its predicate throws, the logger calls
`onReporterError(error, record, reporter)` when configured, then continues with the next
reporter. For a filtered reporter, the callback receives the wrapper.
