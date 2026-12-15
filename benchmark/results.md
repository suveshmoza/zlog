# Logger benchmark results

This benchmark compares zlog with other loggers that support Node.js and browsers.
It measures filtered calls, console handoff, and JSON serialization using in-memory sinks.

## Benchmark environment

- Measured 2026-12-15T11:28:22.455Z.
- Apple M4 with 10 logical cores, running darwin 27.3.0 on arm64.
- Runtimes used were Node.js 26.15.0, Bun 1.5.0 (174554cc2), Google Chrome 158.0.8127.109.
- 7 samples per case with shuffle seed 24819, a 35 ms warmup, and a 65 ms timing target.

Package versions

- `zlog` 0.1.0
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
| `loglevel` | 0.27 | 0.11 | 0.27 |
| `zlog` | 2.95 | 0.23 | 1.01 |
| `pino` | 3.23 | 0.12 | 0.27 |
| `tslog` | 4.11 | 2.17 | 4.39 |
| `debug` | 4.43 | 3.75 | 1.87 |
| `consola` | 5.02 | 0.71 | 4.32 |
| `@logtape/logtape` | 19.23 | 42.01 | 11.35 |

### Console to memory

| Logger | Node.js | Bun | Chrome |
| --- | ---: | ---: | ---: |
| `loglevel` | 4.52 | 3.75 | 3.99 |
| `zlog` | 53.47 | 36.46 | 53.60 |
| `consola` | 243.04 | 268.15 | 147.56 |
| `debug` | 549.37 | 207.14 | 412.28 |
| `@logtape/logtape` | 1671.33 | 610.31 | 1137.37 |
| `tslog` | 1874.55 | 950.70 | 1511.13 |
| `pino` | — | — | 39.55 |

### JSON to memory

| Logger | Node.js | Bun | Chrome |
| --- | ---: | ---: | ---: |
| `pino` | 303.38 | 164.03 | — |
| `zlog` | 564.27 | 494.39 | 483.47 |
| `tslog` | 1012.67 | 762.09 | 802.53 |
| `@logtape/logtape` | 2212.39 | 838.84 | 1624.16 |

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
