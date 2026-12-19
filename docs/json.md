# JSON output

Use `createJsonReporter()` to write one JSON object per log record. This keeps request
IDs, durations and other fields searchable without parsing a console message.

## Write to stdout

```ts
import { createLogger } from '@suveshmoza/zlog';
import { createJsonReporter } from '@suveshmoza/zlog/json';

const logger = createLogger({ reporters: [createJsonReporter()] });
const request = logger.child({
    scope: 'http',
    context: { requestId: 'r17' },
});

request.info('Request complete', { status: 200, durationMs: 42 });
```

The default writer calls `console.log` once per record. The example below expands one
line for readability. The timestamp is in milliseconds since the Unix epoch.

```json
{
    "level": "info",
    "timestamp": 1741950000000,
    "args": ["Request complete", { "status": 200, "durationMs": 42 }],
    "scope": "http",
    "context": { "requestId": "r17" }
}
```

The reporter omits `scope` and `context` when unset. It preserves the argument list,
so `logger.info('Port %d', 3000)` produces `"args": ["Port %d", 3000]`.
Use [child loggers](./children.md) for fields that belong on every record in a request.

## Choose a destination

Pass a writer to receive one serialized string with no trailing newline. If you write
directly to a stream, add the newline yourself. This Node.js example keeps stdout free
for a command's result.

```ts
import { createLogger } from '@suveshmoza/zlog';
import { createJsonReporter } from '@suveshmoza/zlog/json';

const logger = createLogger({
    reporters: [
        createJsonReporter((line) => process.stderr.write(line + '\n')),
    ],
});

logger.warn('Retrying', { attempt: 2 });
```

To send only selected records to this writer, [filter the reporter](./reporters.md).

## How values serialize

| Input                           | JSON output                                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `bigint`                        | A decimal string, so `9007199254740999n` becomes `"9007199254740999"`.                                                                      |
| `Error`                         | An object with `name`, `message`, available `stack` and `cause`, and enumerable fields such as `code`. Nested causes follow the same rules. |
| Circular reference              | The string `"[Circular]"`. A shared object in sibling fields appears in both places.                                                        |
| `undefined`, functions, symbols | Omitted from objects and written as `null` in arrays, including `args`.                                                                     |
| `NaN`, `Infinity`, `-Infinity`  | `null`.                                                                                                                                     |
| Valid `Date`                    | An ISO timestamp string.                                                                                                                    |

Choose the fields you log. zlog does not redact secrets, and [text error options](./errors.md)
such as `stack: false` have no effect on JSON. For a shorter error record, pass an object
with only the fields you want to keep.

Serialization can run getters and `toJSON` methods. If serialization or a writer throws
synchronously, the logger calls [`onReporterError`](./api.md#standard-logger) when configured
and continues with the remaining reporters.

## Use JSON in a CLI

Set `reporter: 'json'` on the [CLI logger](./cli.md) to include the method name as `type`
and the numeric `severity`. For structured calls, the full input object appears in
`message`, including custom fields.

```ts
import { createLogger } from '@suveshmoza/zlog/cli';

const cli = createLogger({ reporter: 'json' });
cli.ready({ message: 'Listening', port: 3000 });
```

Here `type` is `"ready"`, `level` is `"info"`, `severity` is `3` and `message.port` is `3000`.
CLI JSON output uses the target's `log` method for every level.
