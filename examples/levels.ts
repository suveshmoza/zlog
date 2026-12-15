import { createLogger } from '../src/index.ts';

const logger = createLogger({
    level: 'trace',
    console: { prefix: 'label', color: false },
});

logger.trace('Entering the job scheduler');
logger.debug('Loaded the retry schedule');
logger.info('Job scheduler started');
logger.log('Workers are accepting jobs'); // Uses the same [INFO] label as info().
logger.warn('A job needs a retry');
logger.error('A job reached its retry limit');

logger.level = 'warn';
logger.debug('Checked the retry queue'); // Filtered at the warn threshold.
