import { createRoutedConsoleReporter } from './console-routing.js';
import type {
    ConsoleTarget,
    Reporter,
    RoutedConsoleReporterOptions,
} from './index.js';

export function createFancyReporter(
    target?: ConsoleTarget,
    options?: RoutedConsoleReporterOptions,
): Reporter {
    return createRoutedConsoleReporter('icon', target, options);
}
