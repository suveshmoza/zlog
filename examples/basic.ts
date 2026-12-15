import { createLogger } from '../src/index.ts';

const log = createLogger();

log.info('Listening on port %d', 3000);
log.log('Loaded configuration', { cache: true, retries: 2 });
log.warn('Retrying upstream request', { attempt: 2 });
