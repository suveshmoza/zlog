import { createPrefixedConsoleReporter } from './console-reporter.js';

const thresholdLevels = ['trace', 'debug', 'info', 'warn', 'error'] as const;
type ThresholdLevel = (typeof thresholdLevels)[number];

export type LogLevel = ThresholdLevel | 'success';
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
    log(...logArguments: unknown[]): void;
    warn(...logArguments: unknown[]): void;
    error(...logArguments: unknown[]): void;
}

export interface ConsoleTarget {
    debug?(...logArguments: unknown[]): void;
    info?(...logArguments: unknown[]): void;
    log?(...logArguments: unknown[]): void;
    warn?(...logArguments: unknown[]): void;
    error?(...logArguments: unknown[]): void;
}

interface LoggerState {
    thresholdIndex: number;
    reporters: readonly Reporter[];
    onReporterError: LoggerOptions['onReporterError'];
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

    const state = {
        thresholdIndex,
        reporters: reporterSnapshot,
        onReporterError,
    };
    return buildLogger(state);
}

function getThresholdLevelIndex(level: ThresholdLevel): number {
    const levelIndex = thresholdLevels.indexOf(level);
    if (levelIndex < 0) {
        throw new RangeError(`Unknown log level: ${String(level)}`);
    }
    return levelIndex;
}

function getLogLevelIndex(level: LogLevel): number {
    return getThresholdLevelIndex(level === 'success' ? 'info' : level);
}

function getThresholdIndex(level: LogThreshold): number {
    if (level === 'silent') {
        return silentLevelIndex;
    }
    return getThresholdLevelIndex(level);
}

function createLogMethod(
    state: LoggerState,
    level: LogLevel,
    scope: string | undefined,
    context: LogContext | undefined,
): Logger['info'] {
    const levelIndex = getLogLevelIndex(level);
    const { reporters, onReporterError } = state;
    const reporterCount = reporters.length;

    return (...logArguments) => {
        if (levelIndex < state.thresholdIndex) {
            return;
        }
        if (reporterCount === 0) {
            return;
        }

        const record: LogRecord = {
            level,
            timestamp: Date.now(),
            args: logArguments,
            scope,
            context,
        };
        for (
            let reporterIndex = 0;
            reporterIndex < reporterCount;
            reporterIndex++
        ) {
            // The private snapshot has exactly reporterCount callable entries.
            const reporter = reporters[reporterIndex]!;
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

function buildLogger(
    state: LoggerState,
    scope?: string,
    context?: LogContext,
): Logger {
    const info = createLogMethod(state, 'info', scope, context);

    return {
        get level() {
            // The silent threshold is one index past the last log level.
            return thresholdLevels[state.thresholdIndex] ?? 'silent';
        },
        set level(level) {
            state.thresholdIndex = getThresholdIndex(level);
        },
        isEnabled(level) {
            const levelIndex = getLogLevelIndex(level);
            if (levelIndex < state.thresholdIndex) {
                return false;
            }
            return state.reporters.length > 0;
        },
        child({ scope: name, context: fields } = {}) {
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

            return buildLogger(
                state,
                childScope,
                mergeContext(context, fields),
            );
        },
        trace: createLogMethod(state, 'trace', scope, context),
        debug: createLogMethod(state, 'debug', scope, context),
        info,
        success: createLogMethod(state, 'success', scope, context),
        log: info,
        warn: createLogMethod(state, 'warn', scope, context),
        error: createLogMethod(state, 'error', scope, context),
    };
}
