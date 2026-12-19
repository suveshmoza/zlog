import type { LogLevel, LogThreshold } from './index.js';

/** String literals for event names and thresholds. */
export const LogLevels = Object.freeze({
    trace: 'trace',
    debug: 'debug',
    info: 'info',
    success: 'success',
    warn: 'warn',
    error: 'error',
    silent: 'silent',
} as const satisfies { [Name in LogLevel | LogThreshold]: Name });
