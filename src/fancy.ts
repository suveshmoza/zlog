import { createPrefixedConsoleReporter } from './console-reporter.js';
import type {
    ConsoleReporterOptions,
    ConsoleTarget,
    Reporter,
} from './index.js';

export function createFancyReporter(
    target?: ConsoleTarget,
    options?: ConsoleReporterOptions,
): Reporter {
    return createPrefixedConsoleReporter('icon', target, options);
}
