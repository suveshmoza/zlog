import { createLogger } from '../src/index.ts';

const log = createLogger({
    console: {
        prefix: 'label',
        color: true,
        environment: {
            isCI: (env) => env.COMPANY_BUILD === '1',
            isTest: (env) => env.FIXTURE_RUN === '1',
        },
    },
});

log.info('Checking release artifacts');
log.success('Release artifacts verified');
