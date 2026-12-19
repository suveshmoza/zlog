import { resolveConsoleColor } from './console-color.js';
import { directWriters, type Emit } from './direct.js';
import type {
    ConsolePrefix,
    ConsoleReporterOptions,
    ConsoleTarget,
    LogContext,
    LogLevel,
    Reporter,
} from './index.js';

export const levelDefaults = {
    trace: ['debug', '↳', 'gray'],
    debug: ['debug', '•', 'magenta'],
    info: ['info', 'ℹ', 'cyan'],
    success: ['info', '✔', 'green'],
    fail: ['info', '✗', 'red'],
    log: ['log', '', 'white'],
    warn: ['warn', '⚠', 'yellow'],
    error: ['error', '✖', 'red'],
    fatal: ['error', '‼', 'red'],
} as const;

export const palette = {
    black: [30, 0x000000],
    red: [31, 0xef4444],
    green: [32, 0x22c55e],
    yellow: [33, 0xeab308],
    blue: [34, 0x3b82f6],
    magenta: [35, 0xd946ef],
    cyan: [36, 0x06b6d4],
    white: [37, 0xffffff],
    gray: [90, 0x808080],
} as const;

type PreparedPrefix = readonly [format: string, ...values: string[]];

function literalPrefix(text: string): PreparedPrefix {
    // Only custom text containing '%' needs a native substitution.
    return text.includes('%') ? ['%s', text] : [text];
}

function nearestAnsi(rgb: number): number {
    let nearest: number = palette.black[0];
    let smallestDistance = Infinity;
    for (const [code, sample] of Object.values(palette)) {
        const distance =
            ((rgb >>> 16) - (sample >>> 16)) ** 2 +
            (((rgb >>> 8) & 255) - ((sample >>> 8) & 255)) ** 2 +
            ((rgb & 255) - (sample & 255)) ** 2;
        if (distance < smallestDistance) {
            nearest = code;
            smallestDistance = distance;
        }
    }
    return nearest;
}

function preparePrefix(
    level: LogLevel,
    prefix: ConsolePrefix,
    theme: ConsoleReporterOptions['theme'],
    depth: number | 'css',
): PreparedPrefix {
    const [, defaultIcon, defaultColor] = levelDefaults[level];
    const override = theme?.[level];
    const icon = override?.icon ?? defaultIcon;
    if (typeof icon !== 'string' || /[\p{Cc}\u2028\u2029]/u.test(icon)) {
        throw new TypeError(`Console icon for ${level} must be plain text`);
    }

    const label =
        prefix === 'icon' || level === 'log' ? '' : `[${level.toUpperCase()}]`;
    const glyph = prefix === 'label' ? '' : icon;
    const text = glyph && label ? `${glyph} ${label}` : glyph || label;
    const color = override?.color ?? defaultColor;
    let rgb = 0;
    let ansiCode: number | undefined;
    if (color !== false) {
        if (Object.hasOwn(palette, color)) {
            [ansiCode, rgb] = palette[color as keyof typeof palette];
        } else if (typeof color === 'string' && /^#[\da-f]{6}$/i.test(color)) {
            rgb = Number.parseInt(color.slice(1), 16);
        } else {
            throw new TypeError(`Invalid console color for ${level}: ${color}`);
        }
    }
    if (!text || depth === 0 || color === false) {
        return literalPrefix(text);
    }
    if (depth === 'css') {
        const hex = rgb.toString(16).padStart(6, '0');
        const style = `color: #${hex}`;
        return text.includes('%')
            ? ['%c%s%c', style, text, '']
            : [`%c${text}%c`, style, ''];
    }

    const code =
        ansiCode ??
        (depth === 24
            ? `38;2;${rgb >>> 16};${(rgb >>> 8) & 255};${rgb & 255}`
            : nearestAnsi(rgb));
    return literalPrefix(`\x1b[${code}m${text}\x1b[39m`);
}

export function createPrefixedConsoleReporter(
    defaultPrefix: ConsolePrefix,
    target?: ConsoleTarget,
    options: ConsoleReporterOptions = {},
    route?: (
        level: LogLevel,
        method: keyof ConsoleTarget,
    ) => keyof ConsoleTarget,
): Reporter {
    const prefix = options.prefix ?? defaultPrefix;
    if (prefix !== 'icon' && prefix !== 'label' && prefix !== 'both') {
        throw new TypeError(`Invalid console prefix: ${prefix}`);
    }
    const { stdout, stderr } = resolveConsoleColor(options, target);
    const prefixes = {} as Record<LogLevel, ConsoleFormat>;
    for (const level of Object.keys(levelDefaults) as LogLevel[]) {
        const nativeMethod = levelDefaults[level][0];
        const method = route ? route(level, nativeMethod) : nativeMethod;
        const depth = method === 'warn' || method === 'error' ? stderr : stdout;
        const prefixValues = preparePrefix(level, prefix, options.theme, depth);
        const text = prefixValues[0];
        prefixes[level] = {
            method,
            prefixValues,
            text,
            literal: text + ' %s',
            template: undefined,
            formatted: '',
        };
    }

    const writeConsole: Emit = (level, args, scope, context) => {
        const prepared = prefixes[level];
        const output = target ?? globalThis.console;
        const method = output?.[prepared.method];
        const write = typeof method === 'function' ? method : output?.log;
        if (typeof write !== 'function') {
            return;
        }

        const first = args[0];
        if (args.length === 1) {
            writeValue(output, write, prepared, scope, context, first);
        } else if (args.length === 2 && typeof first === 'string') {
            writeValue(output, write, prepared, scope, context, args[1], first);
        } else {
            writeWithPrefix(
                output,
                write,
                prepared.prefixValues,
                args,
                scope,
                context,
            );
        }
    };

    const reporter: Reporter = ({ level, args, scope, context }) =>
        writeConsole(level, args, scope, context);
    directWriters.set(reporter, writeConsole);
    return reporter;
}

interface ConsoleFormat {
    method: keyof ConsoleTarget;
    prefixValues: PreparedPrefix;
    text: string;
    literal: string;
    template: string | undefined;
    formatted: string;
}

function formatMessage(prefix: ConsoleFormat, template: string): string {
    if (!prefix.text) {
        return template;
    }
    if (prefix.template === template) {
        return prefix.formatted;
    }
    if (
        prefix.template === undefined &&
        template.length <= 64 &&
        template.includes('%')
    ) {
        // Keep one short template per level. Copy it so a slice can't retain a large string.
        prefix.template = template.split('').join('');
        prefix.formatted = prefix.text + ' ' + prefix.template;
        return prefix.formatted;
    }
    return prefix.text + ' ' + template;
}

// Fixed-size calls keep the common cases out of the variable-length argument builder.
function writeValue(
    output: ConsoleTarget,
    write: NonNullable<ConsoleTarget['log']>,
    prepared: ConsoleFormat,
    scope: string | undefined,
    context: LogContext | undefined,
    value: unknown,
    message?: string,
): void {
    const prefix = prepared.prefixValues;
    if (scope === undefined && context === undefined) {
        if (message === undefined && !prepared.text) {
            Reflect.apply(write, output, [value]);
            return;
        }
        const format =
            message !== undefined
                ? formatMessage(prepared, message)
                : typeof value === 'string'
                  ? prepared.literal
                  : prepared.text;
        if (prefix.length === 1) {
            Reflect.apply(write, output, [format, value]);
            return;
        }
        if (prefix.length === 3) {
            Reflect.apply(write, output, [format, prefix[1], prefix[2], value]);
            return;
        }
    }
    writeWithPrefix(
        output,
        write,
        prefix,
        message === undefined ? [value] : [message, value],
        scope,
        context,
    );
}

function writeWithPrefix(
    output: ConsoleTarget,
    write: NonNullable<ConsoleTarget['log']>,
    prepared: PreparedPrefix,
    logArguments: readonly unknown[],
    scope: string | undefined,
    context: LogContext | undefined,
): void {
    let format = prepared[0];
    if (!format && scope === undefined && context === undefined) {
        Reflect.apply(write, output, logArguments);
        return;
    }
    // Prepared prefixes and scopes preserve any literal '%' characters.
    if (scope !== undefined) {
        format += format ? ' [%s]' : '[%s]';
    }
    if (context !== undefined) {
        format += format ? ' %O' : '%O';
    }

    const first = logArguments[0];
    let start = 0;
    if (typeof first === 'string') {
        if (logArguments.length === 1) {
            format += ' %s';
        } else {
            start = 1;
            format += ' ' + first;
        }
    }

    if (prepared.length === 1 && logArguments.length - start === 1) {
        const value = logArguments[start];
        if (scope !== undefined && context !== undefined) {
            Reflect.apply(write, output, [format, scope, context, value]);
        } else if (scope !== undefined || context !== undefined) {
            Reflect.apply(write, output, [format, scope ?? context, value]);
        } else {
            Reflect.apply(write, output, [format, value]);
        }
        return;
    }

    const values: unknown[] = prepared.slice();
    values[0] = format;
    if (scope !== undefined) {
        values.push(scope);
    }
    if (context !== undefined) {
        values.push(context);
    }
    for (let index = start; index < logArguments.length; index++) {
        values.push(logArguments[index]);
    }
    Reflect.apply(write, output, values);
}
