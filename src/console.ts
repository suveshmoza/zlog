import { createPrefixedConsoleReporter } from './console-reporter.js';
import type {
    ConsoleReporterOptions,
    ConsoleTarget,
    Reporter,
} from './index.js';

export function createConsoleReporter(
    target?: ConsoleTarget,
    options?: ConsoleReporterOptions,
): Reporter {
    return createPrefixedConsoleReporter('label', target, options);
}
