import { type ConsoleTheme, createLogger } from '../src/index.ts';

const deployTheme = {
    info: { icon: '◆', color: 'blue' },
    success: { icon: '✓', color: '#34d399' },
    debug: { color: false },
} satisfies ConsoleTheme;

const log = createLogger({
    level: 'debug',
    console: { prefix: 'both', theme: deployTheme },
});

log.info('Deploying %s', 'v1.2.0');
log.debug('Using the cached artifact');
log.success('Release published');
