import { levelDefaults, type palette } from './console-reporter.js';
import type { LogLevel, LogRecord } from './index.js';
import type { CliMessage } from './message.js';

export const levels = Object.freeze({
    silent: -Infinity,
    fatal: 0,
    error: 0,
    warn: 1,
    log: 2,
    info: 3,
    success: 3,
    fail: 3,
    start: 3,
    ready: 3,
    debug: 4,
    trace: 5,
    verbose: Infinity,
});

export type CliThreshold = keyof typeof levels | number;

export function threshold(value: CliThreshold): number {
    if (typeof value === 'number' && !Number.isNaN(value)) {
        return value;
    }
    if (typeof value === 'string' && Object.hasOwn(levels, value)) {
        return levels[value];
    }
    throw new RangeError(`Unknown CLI threshold: ${String(value)}`);
}

export interface CliRecord extends LogRecord {
    /** The method name, including custom types. level remains a built-in name. */
    readonly type: string;
    readonly message?: CliMessage;
    readonly severity: number;
}

export interface CliType {
    level: LogLevel | number;
    icon?: string;
    label?: string;
    color?: keyof typeof palette | false;
    stream?: 'stdout' | 'stderr';
}

export interface ResolvedType {
    name: string;
    level: LogLevel;
    severity: number;
    icon: string;
    label: string;
    color: NonNullable<CliType['color']>;
    stream: NonNullable<CliType['stream']>;
}

function methodLevel(name: string, value: CliType['level']): LogLevel {
    if (typeof value !== 'number' && !Object.hasOwn(levelDefaults, value)) {
        throw new RangeError(`Unknown log level: ${value}`);
    }
    if (Object.hasOwn(levelDefaults, name)) {
        return name as LogLevel;
    }
    return typeof value === 'string' ? value : 'info';
}

const reserved = new Set([
    'level',
    'child',
    'isEnabled',
    'warnOnce',
    'logOnce',
    'resetOnce',
    'pause',
    'resume',
    'flush',
    'then',
    'prototype',
    'silent',
    'verbose',
]);

const lifecycle = {
    start: { level: 'info', icon: '◐' },
    ready: { level: 'info', icon: '✔', color: 'green' },
} satisfies Record<string, CliType>;

export function resolveTypes(overrides: Record<string, CliType> = {}) {
    const types: Record<string, CliType> = { ...lifecycle, ...overrides };
    const result = new Map<string, ResolvedType>();
    const entries = new Set([
        ...Object.keys(levelDefaults),
        ...Object.keys(types),
    ]);
    for (const name of entries) {
        if (
            !name ||
            name in Object.prototype ||
            reserved.has(name) ||
            /[\p{Cc}\u2028\u2029]/u.test(name)
        ) {
            throw new TypeError(`Invalid log type: ${name}`);
        }
        const custom = Object.hasOwn(types, name) ? types[name] : undefined;
        const value = custom ? custom.level : (name as LogLevel);
        const level = methodLevel(name, value);
        const severity = threshold(value);
        const [method, icon, color] = levelDefaults[level];
        const stream =
            custom?.stream ??
            (method === 'warn' || method === 'error' ? 'stderr' : 'stdout');
        const label = custom?.label ?? name.toUpperCase();
        const glyph =
            custom?.icon ??
            (name === level && custom?.label === undefined ? icon : '');
        if (
            !Number.isFinite(severity) ||
            (stream !== 'stdout' && stream !== 'stderr') ||
            typeof glyph !== 'string' ||
            typeof label !== 'string' ||
            /[\p{Cc}\u2028\u2029]/u.test(glyph + label)
        ) {
            throw new TypeError(`Invalid log type settings: ${name}`);
        }
        result.set(name, {
            name,
            level,
            severity,
            icon: glyph,
            label,
            color: custom?.color ?? color,
            stream,
        });
    }
    return result;
}
