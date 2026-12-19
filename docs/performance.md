# Performance

The most effective way to reduce logging overhead is to skip work for disabled messages.
Choose a threshold once and check it before building expensive arguments.

## Skip work when a level is disabled

```ts
import { createLogger } from '@suveshmoza/zlog';

const logger = createLogger();
const cache = new Map([
    ['profile', 8],
    ['posts', 12],
]);

if (logger.isEnabled('debug')) {
    logger.debug('Cache entries', Array.from(cache.entries()));
}
```

At the default `info` threshold, the array is never allocated. Passing the same
expression directly to `debug()` would create the array before the logger could filter it.

## Choose the output you need

- Use the root logger for console output. Import the [JSON reporter](./json.md) only
  when you need serialization.
- Use [CLI logging](./cli.md) for custom methods, repeated messages and interactive prompts.
  [Terminal timestamps](./terminal.md) are off by default. Enabling them adds local time
  formatting and line measurement when the output width is known.
- For separate destinations, [filter records](./reporters.md) before running an expensive reporter.

## Read the benchmark

The [recorded run](https://github.com/suveshmoza/zlog/blob/main/benchmark/results.md)
uses in-memory targets. It measures the work up to the point where a reporter hands
off a message, excluding the cost of writing to a real terminal, file or network.

| Case              | What the benchmark measures                                     |
| ----------------- | --------------------------------------------------------------- |
| Filtered calls    | Calling a method below the active threshold                     |
| Console to memory | Formatting arguments for the console and passing them to a sink |
| JSON to memory    | Serializing a record and passing the resulting string to a sink |

Compare medians within the same runtime and workload. The recorded run is a snapshot.
Run the benchmark on your hardware to measure the checkout you intend to use.

## Run it locally

From the repository root, use Bun to build the package and run the Bun cases.
A separate output name keeps the tracked results intact.

```sh
bun install --frozen-lockfile --ignore-scripts
bun run benchmark --runtime bun --output local
```

Use `--runtime node` or `--runtime chrome` for a different runtime. Omit the runtime
flag to run all three. The full comparison requires Node.js 22+ and Chrome.
Use `--node PATH` and `--chrome PATH` to select specific executables.
