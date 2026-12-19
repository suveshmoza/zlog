# Format errors for a terminal

Use `formatError` to render an error and its causes as text. Pass the original error to the
logger when another reporter needs its stack, cause, or custom fields.

```ts
import { formatError } from '@suveshmoza/zlog/errors';

const error = new Error('Build failed', {
    cause: new Error('Missing entrypoint'),
});

console.error(formatError(error, { stack: false }));
```

```text
Build failed

  [cause]: Missing entrypoint
```

By default, the formatter separates each stack from its message with a blank line and
indents frames by four spaces. Set `basic: true` for two spaces and no blank line.
With `stack: false`, it skips stack access throughout the cause chain.

Set `cwd` to the project directory to shorten file paths beneath it. The default is the
current working directory when available. The formatter preserves multiline messages
and stops at a circular cause with `[Circular]`.

The JSON reporter keeps structured errors, including their original stack and enumerable
fields. Text formatting options apply only to the string returned by `formatError`.
