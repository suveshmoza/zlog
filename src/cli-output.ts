import type { CliRecord, ResolvedType } from './cli-types.js';
import { isCi, resolveConsoleColor } from './console-color.js';
import { palette } from './console-reporter.js';
import { type ErrorFormatOptions, formatError } from './errors.js';
import type { ConsoleReporterOptions, ConsoleTarget } from './index.js';
import { createJsonReporter } from './json.js';
import { withAdditional } from './message.js';

export type CliOutput = 'auto' | 'basic' | 'fancy' | 'json';

export function useBasicOutput(mode: CliOutput) {
    if (mode === 'basic') {
        return true;
    }
    if (mode !== 'auto') {
        if (mode !== 'fancy' && mode !== 'json') {
            throw new TypeError(`Invalid CLI reporter: ${mode}`);
        }
        return false;
    }
    const env = typeof process === 'undefined' ? undefined : process.env;
    return Boolean(
        env &&
        (isCi(env) ||
            env.NODE_ENV === 'test' ||
            env.NODE_TEST_CONTEXT ||
            (env.TEST && env.TEST !== 'false' && env.TEST !== '0')),
    );
}

export interface OutputOptions {
    reporter?: CliOutput;
    errors?: Pick<ErrorFormatOptions, 'stack' | 'cwd'>;
    target?: ConsoleTarget;
    color?: ConsoleReporterOptions['color'];
}

export function createOutput(
    options: OutputOptions,
    types: Map<string, ResolvedType>,
) {
    const { target } = options;
    const mode = options.reporter ?? 'auto';
    const basic = useBasicOutput(mode);
    if (mode === 'json') {
        return createJsonReporter((line) =>
            (target ?? globalThis.console).log?.(line),
        );
    }
    const errors = { ...options.errors, basic };
    const depths = basic
        ? { stdout: 0, stderr: 0 }
        : resolveConsoleColor(options, target);
    const prefixes = new Map<string, string>();
    for (const { name, icon, label, stream, color } of types.values()) {
        const prefix =
            name === 'log' ? '' : basic ? '[' + name + ']' : icon || label;
        if (color !== false && !Object.hasOwn(palette, color)) {
            throw new TypeError(`Invalid color for ${name}`);
        }
        const depth = depths[stream];
        prefixes.set(
            name,
            prefix && color && depth && depth !== 'css'
                ? `\x1b[${palette[color][0]}m${prefix}\x1b[39m`
                : prefix,
        );
    }
    return (record: CliRecord) => {
        const { type, scope, context } = record;
        const additional = record.message?.additional;
        const lines =
            typeof additional === 'string'
                ? additional
                : additional?.join('\n');
        const valuesToPrint = lines
            ? withAdditional(record.args, lines)
            : record.args;
        const args = valuesToPrint.map((value) =>
            value instanceof Error ? formatError(value, errors) : value,
        );
        const output = target ?? globalThis.console;
        const write =
            types.get(type)!.stream === 'stderr'
                ? (output.error ?? output.log)
                : output.log;
        const prefix = [prefixes.get(type), scope && `[${scope}]`]
            .filter(Boolean)
            .join(' ');
        if (!prefix && !context) {
            write?.call(output, ...args);
            return;
        }
        const values: unknown[] = [];
        let format = '';
        if (prefix) {
            values.push(prefix);
            format = '%s';
        }
        if (context) {
            values.push(context);
            format += format ? ' %O' : '%O';
        }
        if (typeof args[0] === 'string' && args.length > 1) {
            write?.call(
                output,
                format + ' ' + args[0],
                ...values,
                ...args.slice(1),
            );
        } else {
            write?.call(output, format, ...values, ...args);
        }
    };
}
