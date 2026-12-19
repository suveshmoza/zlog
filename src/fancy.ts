import { resolveTypes } from './cli-types.js';
import { createRoutedConsoleReporter } from './console-routing.js';
import type {
    ConsoleTarget,
    Reporter,
    RoutedConsoleReporterOptions,
} from './index.js';
import { createTerminalReporter } from './terminal-reporter.js';
import type { TerminalOptions } from './terminal.js';

export type { TerminalOptions } from './terminal.js';

export interface FancyReporterOptions extends RoutedConsoleReporterOptions {
    terminal?: TerminalOptions;
}

export function createFancyReporter(
    target?: ConsoleTarget,
    options?: FancyReporterOptions,
): Reporter {
    if (!options?.terminal) {
        return createRoutedConsoleReporter('icon', target, options);
    }
    const types = resolveTypes();
    for (const type of types.values()) {
        const stream = options.streams?.[type.level];
        if (stream !== undefined) {
            if (stream !== 'stdout' && stream !== 'stderr') {
                throw new TypeError(`Invalid console stream for ${type.name}`);
            }
            type.stream = stream;
        }
    }
    return createTerminalReporter(types, target, options);
}
