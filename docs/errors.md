# Format errors

Use `formatError` to render an error and its causes as text. Pass the original error to the
logger when another reporter needs its stack, cause or custom fields.

```ts
import { formatError } from '@suveshmoza/zlog/errors';

const error = new Error('Build failed', {
    cause: new Error('Missing source file'),
});

console.error(formatError(error, { stack: false }));
```

```text
Build failed

  [cause]: Missing source file
```

## Control stack frames

By default, the formatter separates each stack from its message with a blank line and
indents frames by four spaces. Set `basic: true` for two spaces and no blank line.
With `stack: false`, it skips stack access throughout the cause chain.

Set `cwd` to the project directory to shorten file paths beneath it. The default is the
current working directory when available. The formatter preserves multiline messages
and stops at a circular cause with `[Circular]`.

## Format errors in CLI output

The [CLI logger](cli.md) formats `Error` arguments automatically for both text reporters.
Pass `stack` or `cwd` under `errors`. The reporter selects the stack spacing.

```ts
import { createLogger } from '@suveshmoza/zlog/cli';

const logger = createLogger({
    reporter: 'basic',
    errors: { stack: false },
});

logger.error(new Error('Build failed'));
```

```text
[error] Build failed
```

The [JSON reporter](json.md) keeps structured errors, including the original stack,
cause and enumerable fields. Hiding frames in text output leaves this data intact.
