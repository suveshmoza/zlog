import { createConsoleReporter } from '../src/console.ts';
import { createLogger } from '../src/index.ts';

let warningCount = 0;

const logger = createLogger({
    reporters: [
        // Simulate a callback failure before the other reporters run.
        ({ level }) => {
            if (level === 'warn') {
                throw new Error('Simulated metrics sink failure');
            }
        },
        createConsoleReporter(),
        ({ level }) => {
            if (level === 'warn') {
                warningCount++;
            }
        },
    ],
    onReporterError(error, record) {
        const message = error instanceof Error ? error.message : String(error);
        console.error('Reporter failed for %s: %s', record.level, message);
    },
});

logger.info('Inventory check started');
logger.warn('Stock is low for %s', 'notebooks');
console.info('Warnings counted by the final reporter: %d', warningCount);
