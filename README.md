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

## Log levels

- `trace`
- `debug`
- `info` (default)
- `success` (same threshold as `info`)
- `warn`
- `error`

`log()` is an alias for `info()`. Set `log.level = 'silent'` to disable logging.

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
