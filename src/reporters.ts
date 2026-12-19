import type { LogRecord, Reporter } from './index.js';

/**
 * Forward matching records unchanged. Combine filters in a logger's reporters
 * array.
 */
export function filterReporter(
    reporter: Reporter,
    predicate: (record: LogRecord) => boolean,
): Reporter {
    if (typeof reporter !== 'function' || typeof predicate !== 'function') {
        throw new TypeError('Expected a reporter and a predicate function');
    }

    return (record) => {
        if (predicate(record)) {
            reporter(record);
        }
    };
}
