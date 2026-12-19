import type { CliRecord, ResolvedType } from './cli-types.js';
import { resolveConsoleColor } from './console-color.js';
import { palette } from './console-reporter.js';
import type { ConsoleReporterOptions, ConsoleTarget } from './index.js';

export interface OutputOptions {
    target?: ConsoleTarget;
    color?: ConsoleReporterOptions['color'];
}

export function createOutput(
    options: OutputOptions,
    types: Map<string, ResolvedType>,
) {
    const { target } = options;
    const depths = resolveConsoleColor(options, target);
    const prefixes = new Map<string, string>();
    for (const { name, icon, label, stream, color } of types.values()) {
        const prefix = name === 'log' ? '' : icon || label;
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
        const { type, scope, context, args } = record;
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
