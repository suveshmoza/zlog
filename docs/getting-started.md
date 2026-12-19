# Getting started

zlog is a TypeScript logger with no runtime dependencies. It works in Node.js 18+, Bun and
modern browsers. The package ships ES modules and TypeScript declarations.

## Install

::: code-group

```sh [npm]
npm install @suveshmoza/zlog
```

```sh [Bun]
bun add @suveshmoza/zlog
```

```sh [pnpm]
pnpm add @suveshmoza/zlog
```

```sh [Yarn]
yarn add @suveshmoza/zlog
```

:::

Both examples below work on 0.1.2 and later. See [versions](#versions) for the
entry points added in 0.2.0.

## Write your first log

Save this as `server.mjs` and run `node server.mjs` or `bun server.mjs`.

```js
import { createLogger } from '@suveshmoza/zlog';

const logger = createLogger();

logger.debug('Loading configuration');
logger.info('Listening on port %d', 3000);
logger.success('Server ready');
```

```text
ℹ Listening on port 3000
✔ Server ready
```

The default level is `info`, so the debug message stays hidden. Set
`createLogger({ level: 'debug' })` to see all three messages.

The default reporter passes arguments to the runtime's console. You can use
format placeholders like `%d` or pass objects directly.

## Show labels instead of icons

```js
import { createLogger } from '@suveshmoza/zlog';

const logger = createLogger({ console: { prefix: 'label', color: false } });
logger.warn('Retrying request');
```

```text
[WARN] Retrying request
```

## Versions

Version 0.1.2 includes the root logger, `/console`, `/fancy` and `/json`.
Version 0.2.0 adds `/cli`, `/errors`, `/levels` and `/reporters`, along with per-level
stream routing and the `fail()` and `fatal()` methods.

In 0.2.0, `log()` prints without a level prefix by default. Use `info()` to keep
the previous behavior.

If your package manager still installs 0.1.2, you can build the
[0.2.0 tag](https://github.com/suveshmoza/zlog/tree/v0.2.0) with Bun.

```sh
git clone --depth 1 --branch v0.2.0 https://github.com/suveshmoza/zlog.git
cd zlog
bun install --frozen-lockfile --ignore-scripts
bun run build
```

From your application directory, run `npm install /path/to/zlog` with the path to that
checkout.

## Next steps

- [Choose a log level](./levels.md) to control which messages appear.
- [Create a child logger](./children.md) to attach a request ID to every message.
- [Write JSON](./json.md) for a log collector.
- [Build a CLI](./cli.md) with custom methods and terminal output.
