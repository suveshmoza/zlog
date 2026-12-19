# Terminal formatting

The [CLI logger](cli.md) uses fancy output outside CI and tests by default.
Set `reporter: 'fancy'` to select it explicitly. Use `terminal` to customize timestamps,
icons and spacing.

## Show timestamps

Timestamps are off by default, so the reporter skips width detection and time formatting.
Enable them to show the local time on the first line of each message.

```ts
import { createLogger } from '@suveshmoza/zlog/cli';

const logger = createLogger({
    reporter: 'fancy',
    terminal: { timestamps: true },
});

logger.success('Built assets');
```

The reporter reads the width of the destination stream. Set `terminal.columns` to
override it. Setting a width alone leaves timestamps off.

| Available width                                        | Timestamp placement                    |
| ------------------------------------------------------ | -------------------------------------- |
| Unknown or zero                                        | Hidden                                 |
| Under 80 columns, or too little room after the message | Before the message, in brackets        |
| At least 80 columns with room to spare                 | Right-aligned with a two-column margin |

Other lines retain their indentation.

## Customize a standard logger

Use `createTerminalReporter` from `@suveshmoza/zlog/cli` to add the same formatting to a
standard logger. For native console formatting, use
[`createFancyReporter` from `@suveshmoza/zlog/fancy`](routing.md).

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

logger.log('Building assets');
logger.success('Built assets');
logger.warn('Missing source map');
```

```text
Building assets
+  Built assets

 CHECK   Missing source map
```

## Style messages

Warnings, errors and fatal messages use badges with a blank line on either side.
Use backticks for inline code and surround a word with underscores to underline it.
The reporter removes those markers when color is disabled. Plain `log()` output has
no icon or label.

The reporter checks the terminal and locale for Unicode support. Set `terminal.unicode`
to `false` to replace non-ASCII icons with bracketed labels, or `true` to keep them.
Set `terminal.spacing` to the number of spaces after the prefix. It defaults to one.
