import { type CliThreshold, levels } from './cli-types.js';

export interface LevelEnvironment {
    level?: string;
    debug?: string;
    fallback?: CliThreshold;
}

export function environmentLevel(options?: LevelEnvironment): CliThreshold {
    if (!options) {
        return 'info';
    }
    const env = typeof process === 'undefined' ? undefined : process.env;
    function read(name: string) {
        return env && Object.hasOwn(env, name) ? env[name]?.trim() : undefined;
    }
    const raw = read(options.level ?? 'ZLOG_LEVEL');
    if (raw) {
        if (Object.hasOwn(levels, raw)) {
            return raw as keyof typeof levels;
        }
        const value = Number(raw);
        if (!Number.isNaN(value)) {
            return value;
        }
    }
    const debug = read(options.debug ?? 'DEBUG');
    return debug && debug !== 'false' && debug !== '0'
        ? 'debug'
        : (options.fallback ?? 'info');
}
