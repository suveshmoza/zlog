import { createLogger } from '../src/cli.ts';

const logger = createLogger({
    env: { level: 'CONSOLA_LEVEL' },
    throttle: { interval: 1000, limit: 6 },
});

logger.log('WXT 0.21.5');
logger.info('Building %s', 'chrome-mv3');
logger.success('Built extension');
