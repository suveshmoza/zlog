import {
    type CliRecord,
    type ResolvedType,
    resolveTypes,
} from './cli-types.js';
import { resolveConsoleColor } from './console-color.js';
import { palette } from './console-reporter.js';
import { type ErrorFormatOptions, formatError } from './errors.js';
import type {
    ConsoleTarget,
    LogRecord,
    Reporter,
    RoutedConsoleReporterOptions,
} from './index.js';
import {
    formatTerminal,
    supportsUnicode,
    type TerminalOptions,
} from './terminal.js';

function json(value: unknown): string {
    try {
        return (
            JSON.stringify(value, (_key, item) =>
                typeof item === 'bigint' ? String(item) : item,
            ) ?? 'undefined'
        );
    } catch {
        return '[Circular]';
    }
}

function display(value: unknown): string {
    return typeof value === 'object' ? json(value) : String(value);
}

// Some runtimes have no node:util. Keep that import out of browser builds.
function fallbackFormat(...args: unknown[]): string {
    if (typeof args[0] !== 'string') {
        return args.map(display).join(' ');
    }
    let index = 1;
    const text = args[0].replace(/%[%sdifjoOc]/g, (token) => {
        if (token === '%%') {
            return '%';
        }
        if (index === args.length) {
            return token;
        }
        const value = args[index++];
        switch (token) {
            case '%d':
                return typeof value === 'symbol'
                    ? 'NaN'
                    : String(Number(value));
            case '%j':
                return json(value);
            case '%i':
                return String(Number.parseInt(String(value), 10));
            case '%f':
                return String(Number.parseFloat(String(value)));
            case '%c':
                return '';
            default:
                return display(value);
        }
    });
    return [text, ...args.slice(index).map(display)].join(' ');
}

export interface TerminalReporterOptions extends Pick<
    RoutedConsoleReporterOptions,
    'color' | 'environment' | 'streams'
> {
    terminal?: TerminalOptions;
    errors?: Pick<ErrorFormatOptions, 'stack' | 'cwd'>;
}

/** Use CLI terminal formatting with a standard zlog logger. */
export function createTerminalReporter(
    target?: ConsoleTarget,
    options: TerminalReporterOptions = {},
): Reporter {
    const types = resolveTypes();
    for (const type of types.values()) {
        const stream = options.streams?.[type.level];
        if (stream !== undefined) {
            if (stream !== 'stdout' && stream !== 'stderr') {
                throw new TypeError(`Invalid console stream for ${type.name}`);
            }
            type.stream = stream;
        }
    }
    return createTerminalOutput(types, target, options);
}

export function createTerminalOutput(
    types: Map<string, ResolvedType>,
    target: ConsoleTarget | undefined,
    options: TerminalReporterOptions,
) {
    const depths = resolveConsoleColor(options, target);
    const errors = options.errors;
    const terminal = {
        ...options.terminal,
        unicode: options.terminal?.unicode ?? supportsUnicode(),
    };
    const native =
        typeof process === 'undefined'
            ? undefined
            : process.getBuiltinModule?.('util')?.format;
    const format = native ?? fallbackFormat;
    for (const style of Object.values(terminal.theme ?? {})) {
        if (
            style.color !== undefined &&
            style.color !== false &&
            !Object.hasOwn(palette, style.color)
        ) {
            throw new TypeError('Invalid terminal color');
        }
        for (const part of [style.icon, style.label]) {
            if (
                part !== undefined &&
                (typeof part !== 'string' || /[\p{Cc}\u2028\u2029]/u.test(part))
            ) {
                throw new TypeError(
                    'Terminal labels and icons must be plain text',
                );
            }
        }
    }
    for (const [key, value] of [
        ['columns', terminal.columns],
        ['spacing', terminal.spacing],
    ] as const) {
        if (
            value !== undefined &&
            (!Number.isSafeInteger(value) || value < 0 || value > 65536)
        ) {
            throw new RangeError(`Invalid terminal ${key}`);
        }
    }
    return (record: LogRecord & Partial<CliRecord>) => {
        const type =
            types.get(record.type ?? record.level) ?? types.get(record.level)!;
        const { scope, context, args } = record;
        let message =
            args.length === 1 && typeof args[0] === 'string'
                ? args[0]
                : format(
                      ...args.map((arg) =>
                          arg instanceof Error ? formatError(arg, errors) : arg,
                      ),
                  );
        if (context) {
            message = format(context) + ' ' + message;
        }
        if (scope) {
            message = '[' + scope + '] ' + message;
        }
        const additional = record.message?.additional;
        const extra =
            typeof additional === 'string'
                ? additional
                : additional?.join('\n');
        if (extra) {
            message += '\n' + extra;
        }
        const depth = depths[type.stream];
        const line = formatTerminal(
            message,
            type,
            record.timestamp,
            depth !== 0 && depth !== 'css',
            terminal,
        );
        const output = target ?? globalThis.console;
        const write =
            type.stream === 'stderr'
                ? (output.error ?? output.log)
                : output.log;
        write?.call(output, line);
    };
}
