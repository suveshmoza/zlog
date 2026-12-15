import { resolveConsoleColor } from './console-color.js';
import type {
    ConsolePrefix,
    ConsoleReporterOptions,
    ConsoleTarget,
    LogLevel,
    Reporter,
} from './index.js';

const levelDefaults = {
    trace: ['debug', '↳', 'gray'],
    debug: ['debug', '•', 'magenta'],
    info: ['info', 'ℹ', 'cyan'],
    success: ['info', '✔', 'green'],
    warn: ['warn', '⚠', 'yellow'],
    error: ['error', '✖', 'red'],
} as const;

const palette = {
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

    const label = prefix === 'icon' ? '' : `[${level.toUpperCase()}]`;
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
): Reporter {
    const prefix = options.prefix ?? defaultPrefix;
    if (prefix !== 'icon' && prefix !== 'label' && prefix !== 'both') {
        throw new TypeError(`Invalid console prefix: ${prefix}`);
    }
    const { stdout, stderr } = resolveConsoleColor(options, target);
    const prefixes = {} as Record<LogLevel, PreparedPrefix>;
    for (const level of Object.keys(levelDefaults) as LogLevel[]) {
        const method = levelDefaults[level][0];
        const depth = method === 'warn' || method === 'error' ? stderr : stdout;
        prefixes[level] = preparePrefix(level, prefix, options.theme, depth);
    }

    return ({ level, args: logArguments, scope, context }) => {
        const output = target ?? globalThis.console;
        const method = output?.[levelDefaults[level][0]];
        const write = typeof method === 'function' ? method : output?.log;
        if (typeof write !== 'function') {
            return;
        }

        const prepared = prefixes[level];
        let format = prepared[0];
        if (!format && scope === undefined && context === undefined) {
            write.call(output, ...logArguments);
            return;
        }

        // Prepared prefixes and scopes preserve any literal '%' characters.
        const values: unknown[] =
            prepared.length === 1 ? [format] : prepared.slice();
        if (scope !== undefined) {
            format += format ? ' [%s]' : '[%s]';
            values.push(scope);
        }
        if (context !== undefined) {
            format += format ? ' %O' : '%O';
            values.push(context);
        }

        const argumentCount = logArguments.length;
        let argumentIndex = 0;
        const firstArgument = logArguments[0];
        if (typeof firstArgument === 'string') {
            argumentIndex = 1;
            if (argumentCount === 1) {
                // A lone string is literal, even when it contains console format specifiers.
                format += ' %s';
                values.push(firstArgument);
            } else {
                format += ` ${firstArgument}`;
            }
        }
        for (; argumentIndex < argumentCount; argumentIndex++) {
            values.push(logArguments[argumentIndex]);
        }

        values[0] = format;
        Reflect.apply(write, output, values);
    };
}
