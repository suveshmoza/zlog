# Examples

Each example runs on its own. After [installing zlog](./getting-started.md), save a snippet as
`example.mjs` and run `node example.mjs` or `bun example.mjs`.

The CLI examples require [zlog 0.2.0 or later](./getting-started.md#versions).

## Use ASCII status markers

For build logs that pass through a plain text viewer, pair a custom icon with a level label.

```js
import { createLogger } from '@suveshmoza/zlog';

const logger = createLogger({
    console: {
        prefix: 'both',
        color: false,
        theme: { info: { icon: '>' }, success: { icon: '+' } },
    },
});

logger.info('Building assets');
logger.success('Saved %d files', 12);
```

```text
> [INFO] Building assets
+ [SUCCESS] Saved 12 files
```

## Check a warning in a test

A custom [reporter](./reporters.md) can collect the original arguments for assertions.
The test stays independent of console colors and formatting.

```js
import assert from 'node:assert/strict';

import { createLogger } from '@suveshmoza/zlog';

const warnings = [];
const logger = createLogger({
    reporters: [
        ({ level, args }) => {
            if (level === 'warn') {
                warnings.push(args);
            }
        },
    ],
});

logger.info('Starting upload');
logger.warn('Retrying in %d seconds', 3);

assert.deepEqual(warnings, [['Retrying in %d seconds', 3]]);
console.log('Captured one warning');
```

```text
Captured one warning
```

## Warn once across build targets

Use the [CLI logger](./cli.md) with a shared cache when several targets can report the same
problem. The first child to call `warnOnce()` supplies the scope in the output.

```js
import { createLogger } from '@suveshmoza/zlog/cli';

const logger = createLogger({ reporter: 'basic', once: { scope: 'family' } });

for (const scope of ['web', 'desktop']) {
    logger.child({ scope }).warnOnce('Missing source map');
}
```

```text
[warn] [web] Missing source map
```

Call `logger.resetOnce()` before the next build to allow the warning again.

## Summarize a burst of retries

Print the first two messages and group the remaining consecutive matches.
Call `flush()` to print the summary immediately instead of waiting for a second of silence.

```js
import { createLogger } from '@suveshmoza/zlog/cli';

const logger = createLogger({
    reporter: 'basic',
    throttle: { interval: 1000, limit: 2 },
});

for (let attempt = 0; attempt < 5; attempt++) {
    logger.info('Waiting for a connection');
}
logger.flush();
```

```text
[info] Waiting for a connection
[info] Waiting for a connection
[info] Waiting for a connection (repeated 3 times)
```

## Run the repository examples

From the repository root, run `bun examples/basic.ts` or substitute any of these files.

| Example                                                                                              | What it shows                                 |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| [basic.ts](https://github.com/suveshmoza/zlog/blob/main/examples/basic.ts)                           | Pass placeholders and objects to the console. |
| [levels.ts](https://github.com/suveshmoza/zlog/blob/main/examples/levels.ts)                         | Change the threshold while the program runs.  |
| [child-loggers.ts](https://github.com/suveshmoza/zlog/blob/main/examples/child-loggers.ts)           | Attach request context to a nested scope.     |
| [themed-console.ts](https://github.com/suveshmoza/zlog/blob/main/examples/themed-console.ts)         | Customize icons and colors for each level.    |
| [custom-environment.ts](https://github.com/suveshmoza/zlog/blob/main/examples/custom-environment.ts) | Use project-specific CI and test flags.       |
| [fancy-reporter.ts](https://github.com/suveshmoza/zlog/blob/main/examples/fancy-reporter.ts)         | Show deployment progress with icons.          |
| [json-output.ts](https://github.com/suveshmoza/zlog/blob/main/examples/json-output.ts)               | Serialize order details, bigints and errors.  |
| [custom-reporters.ts](https://github.com/suveshmoza/zlog/blob/main/examples/custom-reporters.ts)     | Count warnings and handle reporter failures.  |
