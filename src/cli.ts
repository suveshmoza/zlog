import { type CliMessage, readMessage } from './message.js';
export type { CliMessage } from './message.js';
import { environmentLevel, type LevelEnvironment } from './cli-env.js';
import { createOutput, type OutputOptions } from './cli-output.js';
import {
    type CliRecord,
    type CliThreshold,
    type CliType,
    resolveTypes,
    threshold,
} from './cli-types.js';
import type { ChildOptions, LogContext, LogLevel } from './index.js';

export {
    levels,
    type CliRecord,
    type CliThreshold,
    type CliType,
} from './cli-types.js';

export type { CliOutput } from './cli-output.js';

export type CliReporter = (record: CliRecord) => void;
type Builtin = LogLevel | 'start' | 'ready';
interface Method {
    (message: CliMessage): void;
    (...args: unknown[]): void;
}

export interface CliOptions<Name extends string = never> extends OutputOptions {
    level?: CliThreshold;
    env?: LevelEnvironment;
    types?: Record<Name, CliType>;
    reporters?: readonly CliReporter[];
    onReporterError?(
        error: unknown,
        record: CliRecord,
        reporter: CliReporter,
    ): void;
}

export type CliLogger<Name extends string = never> = Record<
    Builtin | Name,
    Method
> & {
    get level(): number;
    set level(value: CliThreshold);
    child(options?: ChildOptions): CliLogger<Name>;
    isEnabled(name: Builtin | Name): boolean;
};

export function createLogger<Name extends string = never>(
    options: CliOptions<Name> = {},
): CliLogger<Name> {
    const types = resolveTypes(options.types);
    let limit = threshold(options.level ?? environmentLevel(options.env));
    const { onReporterError } = options;
    if (
        onReporterError !== undefined &&
        typeof onReporterError !== 'function'
    ) {
        throw new TypeError('onReporterError must be a function');
    }
    if (options.reporters !== undefined && !Array.isArray(options.reporters)) {
        throw new TypeError('Expected an array of CLI reporters');
    }
    const reporters =
        options.reporters === undefined
            ? [createOutput(options, types)]
            : [...options.reporters];
    if (reporters.some((reporter) => typeof reporter !== 'function')) {
        throw new TypeError('Expected CLI reporter functions');
    }

    function dispatch(record: CliRecord) {
        for (const reporter of reporters) {
            try {
                reporter(record);
            } catch (error) {
                try {
                    onReporterError?.(error, record, reporter);
                } catch {
                    // A bad error handler should not prevent the next delivery.
                }
            }
        }
    }

    function build(scope?: string, context?: LogContext): CliLogger<Name> {
        const logger = {
            get level() {
                return limit;
            },
            set level(value: CliThreshold) {
                limit = threshold(value);
            },
            isEnabled(name: Builtin | Name) {
                const type = types.get(name);
                if (!type) {
                    throw new RangeError(`Unknown log type: ${name}`);
                }
                return reporters.length > 0 && type.severity <= limit;
            },
            child({ scope: part, context: fields }: ChildOptions = {}) {
                if (part !== undefined && typeof part !== 'string') {
                    throw new TypeError('Logger scope must be a string');
                }
                if (
                    fields !== undefined &&
                    (!fields ||
                        typeof fields !== 'object' ||
                        Array.isArray(fields))
                ) {
                    throw new TypeError('Logger context must be an object');
                }
                const childScope = part
                    ? scope
                        ? scope + ':' + part
                        : part
                    : scope;
                return build(
                    childScope,
                    fields ? Object.freeze({ ...context, ...fields }) : context,
                );
            },
        };
        for (const { name, level, severity } of types.values()) {
            const method = (...args: unknown[]) => {
                if (severity <= limit && reporters.length) {
                    dispatch({
                        type: name,
                        level,
                        severity,
                        args,
                        ...readMessage(args),
                        scope,
                        context,
                        timestamp: Date.now(),
                    });
                }
            };
            Object.defineProperty(logger, name, {
                value: method,
                enumerable: true,
            });
        }
        return logger as CliLogger<Name>;
    }
    return build();
}
