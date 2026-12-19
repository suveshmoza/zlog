import type { LogLevel, LogThreshold } from './index.js';

/** String literals for event names and thresholds. */
export const LogLevels = Object.freeze({
    trace: 'trace',
    debug: 'debug',
    info: 'info',
    success: 'success',
    fail: 'fail',
    log: 'log',
    warn: 'warn',
    error: 'error',
    fatal: 'fatal',
    silent: 'silent',
} as const satisfies { [Name in LogLevel | LogThreshold]: Name });
