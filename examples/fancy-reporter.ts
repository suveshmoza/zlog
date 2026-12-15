import { createFancyReporter } from '../src/fancy.ts';
import { createLogger } from '../src/index.ts';

const logger = createLogger({
    level: 'trace',
    reporters: [createFancyReporter()],
});

logger.trace('Inspecting deployment settings');
logger.debug('Loaded the deployment config');
logger.info('Deploying %s', 'v1.2.0');
logger.success('Uploaded the release package');
logger.warn('Health check timed out');
logger.error('Deployment failed');
