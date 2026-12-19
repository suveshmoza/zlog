# Child loggers

Use `child()` to attach a component name, request ID or other fields to every
message from one part of your application.

## Add a scope and context

A scope names the source of a message. Context holds structured fields.
Both are optional.

```ts
import { createLogger } from '@suveshmoza/zlog';

const logger = createLogger();
const http = logger.child({ scope: 'http' });
const request = http.child({
    scope: 'checkout',
    context: { requestId: 'r17' },
});

request.info('Received %s', 'POST /checkout');
http.info('Ready');
```

The default console reporter in Node.js prints the following lines.

```text
ℹ [http:checkout] { requestId: 'r17' } Received POST /checkout
ℹ [http] Ready
```

Nested scopes join with a colon. The request ID stays on the request logger
and its descendants. The parent can handle the next request without carrying
over the previous ID.

[Reporters](./reporters.md) receive `record.scope` and `record.context` separately
from the arguments you passed to `info()`.

## Override fields for one operation

```ts
import { createLogger } from '@suveshmoza/zlog';

const logger = createLogger();
const upload = logger.child({ context: { file: 'logo.svg', attempt: 1 } });
const retry = upload.child({ context: { attempt: 2 } });

upload.info('Uploading'); // file = 'logo.svg', attempt = 1
retry.info('Retrying'); // file = 'logo.svg', attempt = 2
```

zlog copies the top-level fields when you create a child and freezes the merged
context. A child's fields replace matching keys. Nested objects remain shared
by reference.

## Change the level for the whole family

Parents and children share their reporters and [log level](./levels.md). Setting
`request.level = 'debug'` in the first example also enables debug messages on
`http`, `logger` and any other children. Call `createLogger()` again when you need
an independent threshold.
