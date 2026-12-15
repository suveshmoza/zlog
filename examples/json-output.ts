import { createLogger } from '../src/index.ts';
import { createJsonReporter } from '../src/json.ts';

const logger = createLogger({ reporters: [createJsonReporter()] });
const checkoutLogger = logger.child({
    scope: 'checkout',
    context: { orderId: 'order-1042' },
});

checkoutLogger.info('Order total calculated', { totalCents: 4599n });
checkoutLogger.error(
    'Payment authorization failed',
    new Error('Payment gateway timed out'),
);
