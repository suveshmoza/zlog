# Format terminal output

The CLI's fancy output shows icons, diagnostic badges and inline highlighting.
Timestamps are off by default, so logging skips width detection and time formatting.

## Show timestamps

```ts
import { createLogger } from '@suveshmoza/zlog/cli';

const logger = createLogger({
    reporter: 'fancy',
    terminal: { timestamps: true },
});

logger.success('Built extension');
```

At 80 columns or wider, the local time appears on the right of the first line with
a two-column margin. If the line is too long or the terminal is narrower, the time
goes first. Other lines retain their indentation.

The reporter uses the width of the destination stream. Set `terminal.columns` to
override it. A missing or zero width hides the time. Setting a width alone leaves
timestamps off.

## Customize a standard logger

Use `createTerminalReporter` from `/cli` to add the same formatting to a standard
logger. For native console formatting, keep using `createFancyReporter` from
`@suveshmoza/zlog/fancy`.

```ts
import { createLogger } from '@suveshmoza/zlog';
import { createTerminalReporter } from '@suveshmoza/zlog/cli';

const logger = createLogger({
    reporters: [
        createTerminalReporter(undefined, {
            terminal: {
                spacing: 2,
                theme: {
                    success: { icon: '+', color: 'green' },
                    warn: { label: 'CHECK' },
                },
            },
        }),
    ],
});

logger.log('WXT 0.21.5');
logger.success('Built extension');
logger.warn('Missing permission');
```

```text
WXT 0.21.5
+  Built extension

 CHECK   Missing permission
```

Warnings, errors and fatal messages use badges with a blank line on either side.
Use backticks for inline code and surround a word with underscores to underline it.
The reporter removes those markers when color is disabled. Plain `log()` output has
no icon or label.

Set `unicode: false` to replace non-ASCII icons with bracketed labels, or `unicode: true`
to keep them. The default checks the terminal and locale. Set `spacing` to the number
of spaces after the prefix. It defaults to one.
