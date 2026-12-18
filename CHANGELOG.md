# Changelog

## 0.1.2

- Lower the minimum Node.js version from 22 to 18.
- Filter disabled log calls faster and reduce memory use for child loggers.
- Reduce allocations when logging to the console, especially for repeated format strings.
- Speed up JSON logging for simple records while preserving support for errors, bigints, and cycles.

## 0.1.1

- Share console code across entry points and clean up old build chunks before packaging.
- Add the MIT license.

## 0.1.0

- zlog, a small, dependency-free logger
