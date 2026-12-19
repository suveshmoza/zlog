import { createLogger } from '../src/index.ts';

const logger = createLogger({
    level: 'trace',
    console: { prefix: 'label', color: false },
});

logger.trace('Entering the job scheduler');
logger.debug('Loaded the retry schedule');
logger.info('Job scheduler started');
logger.log('Workers are accepting jobs'); // Plain output, even with labels enabled.
logger.fail('Job failed after 245 ms');
logger.warn('A job needs a retry');
logger.error('A job reached its retry limit');

logger.level = 'log';
logger.info('Checked the retry queue'); // Filtered at the log threshold.
logger.log('No workers available');
logger.fatal('The scheduler cannot continue');
