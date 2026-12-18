import type { LogContext, LogLevel, Reporter } from './index.js';

export type Emit = (
    level: LogLevel,
    args: readonly unknown[],
    scope: string | undefined,
    context: LogContext | undefined,
) => void;

// Only exact built-in reporters can assume they receive the original logger arguments.
export const directWriters = new WeakMap<Reporter, Emit>();
