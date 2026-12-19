import { createRoutedConsoleReporter } from './console-routing.js';
import type {
    ConsoleTarget,
    Reporter,
    RoutedConsoleReporterOptions,
} from './index.js';

export function createConsoleReporter(
    target?: ConsoleTarget,
    options?: RoutedConsoleReporterOptions,
): Reporter {
    return createRoutedConsoleReporter('label', target, options);
}
