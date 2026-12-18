# Logger benchmark results

This benchmark compares zlog with other loggers that support Node.js and browsers.
It measures filtered calls, console handoff, and JSON serialization using in-memory sinks.

## Benchmark environment

- Measured 2026-12-18T19:23:02.031Z.
- Apple M4 with 10 logical cores, running darwin 27.3.0 on arm64.
- Runtimes used were Node.js 26.15.1, Bun 1.4.5 (a7733435c), Google Chrome 159.0.8154.110.
- 7 samples per case with shuffle seed 24819, a 35 ms warmup, and a 65 ms timing target.

Package versions

- `zlog` 0.1.2
- `consola` 3.4.2
- `pino` 10.4.0
- `loglevel` 1.9.2
- `debug` 4.4.3
- `@logtape/logtape` 2.4.3
- `tslog` 5.5.1

## Reproduce

```sh
bun install --frozen-lockfile --ignore-scripts
bun run benchmark
```

Use `--node PATH` and `--chrome PATH` to select binaries, `--runtime node|bun|chrome` to
run a single target, and `--output FILE_STEM` to save a separate report.

[Raw samples and settings](results.json)

## Results

Cells show median duration in **ns per call**.
Rows are sorted by the unrounded Node.js median, or by the first runtime shown when
Node.js is absent. A dash indicates a missing measurement.

### Filtered calls

| Logger | Node.js | Bun | Chrome |
| --- | ---: | ---: | ---: |
| `zlog` | 0.27 | 0.12 | 0.30 |
| `loglevel` | 0.27 | 0.12 | 0.29 |
| `pino` | 3.23 | 0.12 | 0.30 |
| `tslog` | 4.17 | 2.14 | 4.47 |
| `debug` | 4.65 | 3.60 | 1.88 |
| `consola` | 5.05 | 0.74 | 4.50 |
| `@logtape/logtape` | 19.34 | 43.23 | 11.48 |

### Console to memory

| Logger | Node.js | Bun | Chrome |
| --- | ---: | ---: | ---: |
| `loglevel` | 4.51 | 3.71 | 4.00 |
| `zlog` | 10.31 | 15.54 | 11.07 |
| `consola` | 240.94 | 397.94 | 149.28 |
| `debug` | 547.31 | 239.97 | 414.66 |
| `@logtape/logtape` | 1670.01 | 655.69 | 1151.62 |
| `tslog` | 1854.73 | 1190.99 | 1540.53 |
| `pino` | — | — | 39.74 |

### JSON to memory

| Logger | Node.js | Bun | Chrome |
| --- | ---: | ---: | ---: |
| `zlog` | 158.40 | 104.65 | 480.26 |
| `pino` | 310.10 | 200.38 | — |
| `tslog` | 1019.96 | 743.31 | 794.09 |
| `@logtape/logtape` | 2329.06 | 844.62 | 1667.08 |

## Workloads

- **Filtered** calls a debug method with a formatted message while the logger is set to info.
  The `debug` package uses a disabled namespace.
- **Console to memory** emits `event %d` with a changing number or uses the library’s equivalent
  interpolation. The sink receives the reporter’s output without rendering it. Some loggers
  forward native arguments, while others format them before handoff. Chrome runs in real pages
  with intercepted console methods, which are the end of the measured logging path.
- **JSON to memory** emits the plain message `event` with a fresh object containing a changing
  `iteration` and fixed `service` field. The sink receives a complete JSON string from
  first-party formatting. Field layout, metadata, and byte count can differ by logger.

Each sample runs in a fresh process or browser frame. A seeded shuffle varies order on each repeat.
Setup, a changing-payload probe, and calibration warmup precede the timed batch. Each batch caps
at 50 million calls. Fast cases can reach the cap before the target duration. The harness checks exact
sink counts before and after draining deferred notifications, then validates the final payload.
The sink retains a counter and the last payload. Terminal and DevTools rendering, disk and network
I/O, and async transport flushes are outside this benchmark.
