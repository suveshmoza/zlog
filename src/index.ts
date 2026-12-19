import { createPrefixedConsoleReporter } from './console-reporter.js';
import { directWriters, type Emit } from './direct.js';

// Inline these positions in the method guards so filtered calls can be elided.
const thresholdLevels = [
    'trace',
    'debug',
    'info',
    'log',
    'warn',
    'error',
] as const;
type ThresholdLevel = (typeof thresholdLevels)[number];

export type LogLevel = ThresholdLevel | 'success' | 'fail' | 'fatal';
export type LogThreshold = ThresholdLevel | 'silent';
export type LogContext = Readonly<Record<string, unknown>>;

export interface LogRecord {
    readonly level: LogLevel;
    readonly timestamp: number;
    readonly args: readonly unknown[];
    readonly scope: string | undefined;
    readonly context: LogContext | undefined;
}

export type Reporter = (record: LogRecord) => void;

export type ConsolePrefix = 'icon' | 'label' | 'both';
export type ConsoleColor =
    | 'black'
    | 'red'
    | 'green'
    | 'yellow'
    | 'blue'
    | 'magenta'
    | 'cyan'
    | 'white'
    | 'gray'
    | `#${string}`;

export interface ConsoleLevelTheme {
    icon?: string;
    color?: ConsoleColor | false;
}

export type ConsoleTheme = Partial<Record<LogLevel, ConsoleLevelTheme>>;
export type ConsoleEnvironmentCheck = (
    env: Readonly<Record<string, string | undefined>>,
) => boolean;

export interface ConsoleEnvironment {
    isCI?: ConsoleEnvironmentCheck;
    isTest?: ConsoleEnvironmentCheck;
}

export interface ConsoleReporterOptions {
    prefix?: ConsolePrefix;
    color?: 'auto' | boolean;
    theme?: ConsoleTheme;
    environment?: ConsoleEnvironment;
}

export interface RoutedConsoleReporterOptions extends ConsoleReporterOptions {
    streams?: Partial<Record<LogLevel, 'stdout' | 'stderr'>>;
}

export interface LoggerOptions {
    level?: LogThreshold;
    console?: ConsoleReporterOptions;
    reporters?: readonly Reporter[];
    onReporterError?(
        error: unknown,
        record: LogRecord,
        reporter: Reporter,
    ): void;
}

export interface ChildOptions {
    scope?: string;
    context?: LogContext;
}

export interface Logger {
    level: LogThreshold;
    isEnabled(level: LogLevel): boolean;
    child(options?: ChildOptions): Logger;
    trace(...logArguments: unknown[]): void;
    debug(...logArguments: unknown[]): void;
    info(...logArguments: unknown[]): void;
    success(...logArguments: unknown[]): void;
    fail(...logArguments: unknown[]): void;
    log(...logArguments: unknown[]): void;
    warn(...logArguments: unknown[]): void;
    error(...logArguments: unknown[]): void;
    fatal(...logArguments: unknown[]): void;
}

export interface ConsoleTarget {
    debug?(...logArguments: unknown[]): void;
    info?(...logArguments: unknown[]): void;
    log?(...logArguments: unknown[]): void;
    warn?(...logArguments: unknown[]): void;
    error?(...logArguments: unknown[]): void;
}

const silentLevelIndex = thresholdLevels.length;

export function createLogger(options: LoggerOptions = {}): Logger {
    const {
        level = 'info',
        reporters: configuredReporters,
        onReporterError,
    } = options;
    if (onReporterError !== undefined) {
        if (typeof onReporterError !== 'function') {
            throw new TypeError('onReporterError must be a function');
        }
    }

    const thresholdIndex = getThresholdIndex(level);
    const reporters =
        configuredReporters === undefined
            ? [
                  createPrefixedConsoleReporter(
                      'icon',
                      undefined,
                      options.console,
                  ),
              ]
            : configuredReporters;
    if (!Array.isArray(reporters)) {
        throw new TypeError('Logger reporters must be an array of functions');
    }

    // Snapshot the list so a caller cannot change the order or bound of dispatch.
    const reporterCount = reporters.length;
    if (reporterCount !== reporterCount >>> 0) {
        throw new RangeError(
            'Logger reporter count must be an unsigned 32-bit integer',
        );
    }
    const reporterSnapshot: Reporter[] = [];
    for (
        let reporterIndex = 0;
        reporterIndex < reporterCount;
        reporterIndex++
    ) {
        const reporter = reporters[reporterIndex];
        if (typeof reporter !== 'function') {
            throw new TypeError(
                'Logger reporters must be an array of functions',
            );
        }
        reporterSnapshot.push(reporter);
    }

    return createFamily(
        thresholdIndex,
        createEmitter(reporterSnapshot, onReporterError),
    );
}

function getThresholdLevelIndex(level: ThresholdLevel): number {
    const levelIndex = thresholdLevels.indexOf(level);
    if (levelIndex < 0) {
        throw new RangeError(`Unknown log level: ${String(level)}`);
    }
    return levelIndex;
}

function getLogLevelIndex(level: LogLevel): number {
    if (level === 'success' || level === 'fail') {
        return 2;
    }
    return level === 'fatal' ? 5 : getThresholdLevelIndex(level);
}

function getThresholdIndex(level: LogThreshold): number {
    if (level === 'silent') {
        return silentLevelIndex;
    }
    return getThresholdLevelIndex(level);
}

function createEmitter(
    reporters: readonly Reporter[],
    onReporterError: LoggerOptions['onReporterError'],
): Emit | undefined {
    if (reporters.length === 0) {
        return undefined;
    }
    if (reporters.length === 1 && !onReporterError) {
        const write = directWriters.get(reporters[0]!);
        if (write) {
            return (level, args, scope, context) => {
                try {
                    write(level, args, scope, context);
                } catch {
                    // Isolate failures just like the general reporter path.
                }
            };
        }
    }

    return (level, args, scope, context) => {
        const record: LogRecord = {
            level,
            timestamp: Date.now(),
            args,
            scope,
            context,
        };
        for (let index = 0; index < reporters.length; index++) {
            const reporter = reporters[index]!;
            try {
                reporter(record);
            } catch (error) {
                try {
                    onReporterError?.(error, record, reporter);
                } catch {
                    // A failed error handler must leave remaining reporters running.
                }
            }
        }
    };
}

function mergeContext(
    context: LogContext | undefined,
    fields: LogContext | undefined,
): LogContext | undefined {
    if (fields === undefined) {
        return context;
    }
    if (fields !== null) {
        if (typeof fields === 'object') {
            if (!Array.isArray(fields)) {
                return Object.freeze({ ...context, ...fields });
            }
        }
    }
    throw new TypeError('Logger context must be an object');
}

function createFamily(thresholdIndex: number, emit: Emit | undefined): Logger {
    // Share the level accessors and emitter across children. Each child's methods
    // close over its metadata together, so detached calls need no receiver.
    const state = { thresholdIndex };
    const level = {
        enumerable: true,
        configurable: true,
        get: () => thresholdLevels[state.thresholdIndex] ?? 'silent',
        set(value: LogThreshold) {
            state.thresholdIndex = getThresholdIndex(value);
        },
    };

    function isEnabled(level: LogLevel): boolean {
        return (
            getLogLevelIndex(level) >= state.thresholdIndex &&
            emit !== undefined
        );
    }

    function buildLogger(scope?: string, context?: LogContext): Logger {
        const logger = {
            isEnabled,
            child({ scope: name, context: fields }: ChildOptions = {}) {
                let childScope = scope;
                if (name !== undefined) {
                    if (typeof name !== 'string') {
                        throw new TypeError('Logger scope must be a string');
                    }
                    if (name.length > 0) {
                        childScope =
                            scope === undefined ? name : `${scope}:${name}`;
                    }
                }

                return buildLogger(childScope, mergeContext(context, fields));
            },
            trace(...args: unknown[]) {
                if (state.thresholdIndex <= 0) {
                    emit?.('trace', args, scope, context);
                }
            },
            debug(...args: unknown[]) {
                if (state.thresholdIndex <= 1) {
                    emit?.('debug', args, scope, context);
                }
            },
            info(...args: unknown[]) {
                if (state.thresholdIndex <= 2) {
                    emit?.('info', args, scope, context);
                }
            },
            success(...args: unknown[]) {
                if (state.thresholdIndex <= 2) {
                    emit?.('success', args, scope, context);
                }
            },
            fail(...args: unknown[]) {
                if (state.thresholdIndex <= 2) {
                    emit?.('fail', args, scope, context);
                }
            },
            log(...args: unknown[]) {
                if (state.thresholdIndex <= 3) {
                    emit?.('log', args, scope, context);
                }
            },
            warn(...args: unknown[]) {
                if (state.thresholdIndex <= 4) {
                    emit?.('warn', args, scope, context);
                }
            },
            error(...args: unknown[]) {
                if (state.thresholdIndex <= 5) {
                    emit?.('error', args, scope, context);
                }
            },
            fatal(...args: unknown[]) {
                if (state.thresholdIndex <= 5) {
                    emit?.('fatal', args, scope, context);
                }
            },
        };
        return Object.defineProperty(logger, 'level', level) as Logger;
    }

    return buildLogger();
}
