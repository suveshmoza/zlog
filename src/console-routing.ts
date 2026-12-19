import { createPrefixedConsoleReporter } from './console-reporter.js';
import type {
    ConsolePrefix,
    ConsoleTarget,
    LogLevel,
    Reporter,
    RoutedConsoleReporterOptions,
} from './index.js';

export function createRoutedConsoleReporter(
    prefix: ConsolePrefix,
    target?: ConsoleTarget,
    options?: RoutedConsoleReporterOptions,
): Reporter {
    const streams = options?.streams;
    if (!streams) {
        return createPrefixedConsoleReporter(prefix, target, options);
    }
    function route(
        level: LogLevel,
        method: keyof ConsoleTarget,
    ): keyof ConsoleTarget {
        const stream = streams?.[level];
        const diagnostic = method === 'warn' || method === 'error';
        switch (stream) {
            case undefined:
                return method;
            case 'stdout':
                return diagnostic ? 'log' : method;
            case 'stderr':
                return diagnostic ? method : 'error';
            default:
                throw new TypeError(
                    `Invalid console stream for ${level}: ${stream}`,
                );
        }
    }
    return createPrefixedConsoleReporter(prefix, target, options, route);
}
