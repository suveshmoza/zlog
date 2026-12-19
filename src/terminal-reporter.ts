import type { CliRecord, ResolvedType } from './cli-types.js';
import { resolveConsoleColor } from './console-color.js';
import { palette } from './console-reporter.js';
import { type ErrorFormatOptions, formatError } from './errors.js';
import type {
    ConsoleReporterOptions,
    ConsoleTarget,
    LogRecord,
} from './index.js';
import {
    formatTerminal,
    supportsUnicode,
    type TerminalOptions,
} from './terminal.js';

function display(value: unknown): string {
    if (typeof value === 'object') {
        try {
            return (
                JSON.stringify(value, (_key, item) =>
                    typeof item === 'bigint' ? String(item) : item,
                ) ?? String(value)
            );
        } catch {
            return '[Circular]';
        }
    }
    return String(value);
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
                return String(Number(value));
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

export function createTerminalReporter(
    types: Map<string, ResolvedType>,
    target: ConsoleTarget | undefined,
    options: Pick<ConsoleReporterOptions, 'color' | 'environment'> & {
        terminal?: TerminalOptions;
        errors?: Pick<ErrorFormatOptions, 'stack' | 'cwd'>;
    },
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
    for (const [name, type] of types) {
        const { color } = type;
        if (color !== false && !Object.hasOwn(palette, color)) {
            throw new TypeError(`Invalid color for ${name}`);
        }
    }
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
        const parts: string[] = [];
        if (scope) {
            parts.push('[' + scope + ']');
        }
        if (context) {
            parts.push(format(context));
        }
        const text =
            args.length === 1 && typeof args[0] === 'string'
                ? args[0]
                : format(
                      ...args.map((arg) =>
                          arg instanceof Error ? formatError(arg, errors) : arg,
                      ),
                  );
        parts.push(text);
        const additional = record.message?.additional;
        const extra =
            typeof additional === 'string'
                ? additional
                : additional?.join('\n');
        const message = parts.join(' ') + (extra ? '\n' + extra : '');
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
