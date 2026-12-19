# Format terminal output

Set `terminal` on the fancy reporter to control timestamps, spacing and per-type styling.

```ts
import { createLogger } from '@suveshmoza/zlog';
import { createFancyReporter } from '@suveshmoza/zlog/fancy';

const logger = createLogger({
    reporters: [
        createFancyReporter(undefined, {
            terminal: {
                timestamps: false,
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

The reporter uses the destination stream's width. At 80 columns or wider the time
appears on the right of the first line, with a two-column margin. If the line is too
long or the terminal is narrower, the time goes first. Other lines retain their
indentation. A missing width hides the time. Use `columns` to override the width or
set `timestamps: false` to hide the time at every width.

Warnings, errors and fatal messages use badges with a blank line on either side.
Use backticks for inline code and surround a word with underscores to underline it.
The reporter removes those markers when color is disabled. Plain `log()` output has
no icon or label.

Set `unicode: false` to replace non-ASCII icons with bracketed labels, or `unicode: true`
to keep them. The default checks the terminal and locale. Set `spacing` to the number
of spaces after the prefix. It defaults to one.
