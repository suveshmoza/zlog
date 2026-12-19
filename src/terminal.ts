import { levelDefaults, palette } from './console-reporter.js';

interface TerminalStyle {
    icon?: string;
    label?: string;
    color?: keyof typeof palette | false;
}

export interface TerminalOptions {
    /** Show the local time when the output width is known. Off by default. */
    timestamps?: boolean;
    /** Override the width for timestamp placement. Zero hides the time. */
    columns?: number;
    unicode?: boolean;
    /** Spaces between the prefix and the first line of the message. */
    spacing?: number;
    theme?: Readonly<Record<string, TerminalStyle>>;
}

interface TerminalType extends Required<TerminalStyle> {
    name: string;
    stream: 'stdout' | 'stderr';
}

export function supportsUnicode(): boolean {
    if (typeof process === 'undefined' || !process?.env) {
        return true;
    }
    const env = process.env;
    if (env.TERM === 'dumb') {
        return false;
    }
    if (process.platform === 'win32') {
        return Boolean(env.WT_SESSION || env.TERM_PROGRAM || env.TERM);
    }
    const locale = env.LC_ALL || env.LC_CTYPE || env.LANG;
    return locale !== 'C' && locale !== 'POSIX';
}

function foreground(text: string, code: number): string {
    return `\x1b[${code}m${text}\x1b[39m`;
}

function prefixFor(
    type: TerminalType,
    diagnostic: 'warn' | 'error' | 'fatal' | undefined,
    color: boolean,
    options: TerminalOptions,
): string {
    if (type.name === 'log') {
        return '';
    }
    const style = options.theme?.[type.name];
    const label = style?.label ?? type.label;
    const icon = style?.icon ?? type.icon;
    if (style && /[\p{Cc}\u2028\u2029]/u.test(label + icon)) {
        throw new TypeError('Terminal labels and icons must be plain text');
    }
    const tint = style?.color ?? type.color;
    const code = color && tint ? palette[tint][0] : 0;
    if (
        diagnostic &&
        style?.icon === undefined &&
        (!icon || icon === levelDefaults[diagnostic][1])
    ) {
        const badge = ` ${label} `;
        return code
            ? `\x1b[${code + 10}m${foreground(badge, 30)}\x1b[49m`
            : badge;
    }
    let glyph = style?.icon ?? style?.label ?? (icon || label);
    if (
        glyph &&
        /[^ -~]/.test(glyph) &&
        !(options.unicode ?? supportsUnicode())
    ) {
        glyph = `[${label}]`;
    }
    return code && glyph ? foreground(glyph, code) : glyph;
}

function highlight(message: string, color: boolean): string {
    let text = message;
    if (text.includes('`')) {
        text = text.replace(/`([^`]+)`/g, (_, code: string) =>
            color ? foreground(code, 36) : code,
        );
    }
    if (text.includes('_')) {
        text = text.replace(
            /(^|\s)_([^_]+)_(?=\s|$)/g,
            (_, space: string, value: string) =>
                space + (color ? `\x1b[4m${value}\x1b[24m` : value),
        );
    }
    return text;
}

// Count terminal columns, ignoring ANSI controls and combining marks. Most lines
// can skip grapheme segmentation entirely.
// eslint-disable-next-line no-control-regex -- Match ANSI control sequences, including OSC links.
const ansi = /\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\))/g;
const wide =
    /[\u1100-\u115f\u2329\u232a\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe10-\ufe19\ufe30-\ufe6f\uff01-\uff60\uffe0-\uffe6\u{20000}-\u{3fffd}]|\p{Emoji_Presentation}/u;
let segmenter: Intl.Segmenter | undefined;

function width(text: string): number {
    const plain = text.includes('\x1b') ? text.replace(ansi, '') : text;
    if (!/[^ -~]/.test(plain)) {
        return plain.length;
    }
    let cells = 0;
    if (
        /\u200d|\ufe0f|\p{Regional_Indicator}/u.test(plain) &&
        typeof Intl.Segmenter === 'function'
    ) {
        segmenter ??= new Intl.Segmenter();
        for (const { segment } of segmenter.segment(plain)) {
            if (!/^[\p{Mark}\p{Cf}\p{Control}]/u.test(segment)) {
                cells +=
                    wide.test(segment) || segment.includes('\ufe0f') ? 2 : 1;
            }
        }
    } else {
        for (const char of plain) {
            if (!/[\p{Mark}\p{Cf}\p{Control}]/u.test(char)) {
                cells += wide.test(char) ? 2 : 1;
            }
        }
    }
    return cells;
}

function withTimestamp(
    line: string,
    timestamp: number,
    columns: number,
    color: boolean,
): string {
    const time = new Date(timestamp).toLocaleTimeString();
    const newline = line.indexOf('\n');
    const first = newline < 0 ? line : line.slice(0, newline);
    const gap = columns < 80 ? 0 : columns - width(first) - width(time) - 2;
    if (gap <= 0) {
        const stamp = `[${time}]`;
        return (color ? foreground(stamp, 90) : stamp) + ' ' + line;
    }
    const stamp = color ? foreground(time, 90) : time;
    return first + ' '.repeat(gap) + stamp + line.slice(first.length);
}

export function formatTerminal(
    message: string,
    type: TerminalType,
    timestamp: number,
    color: boolean,
    options: TerminalOptions = {},
): string {
    const diagnostic =
        type.name === 'warn' || type.name === 'error' || type.name === 'fatal'
            ? type.name
            : undefined;
    const prefix = prefixFor(type, diagnostic, color, options);
    const text = highlight(message, color);
    const separator = prefix && text ? ' '.repeat(options.spacing ?? 1) : '';
    let line = prefix + separator + text;
    if (options.timestamps === true) {
        const columns =
            options.columns ??
            (typeof process !== 'undefined'
                ? process?.[type.stream]?.columns
                : undefined);
        if (columns) {
            line = withTimestamp(line, timestamp, columns, color);
        }
    }
    return diagnostic ? '\n' + line + '\n' : line;
}
