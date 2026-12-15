import { createLogger } from '../src/index.ts';

const logger = createLogger();
const api = logger.child({
    scope: 'api',
    context: { service: 'storefront' },
});
const request = api.child({
    scope: 'checkout',
    context: { requestId: 'req-42' },
});

request.info('Received %s', 'POST /checkout');

// Level changes apply to existing children.
logger.level = 'debug';
request.debug('Validated cart', { itemCount: 2 });

api.info('Ready for the next request');
