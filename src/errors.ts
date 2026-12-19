export interface ErrorFormatOptions {
    /** Use compact stack spacing for basic text output. */
    basic?: boolean;
    /** Show stack frames for the error and each nested cause. Defaults to true. */
    stack?: boolean;
    /**
     * Show files beneath this directory as relative paths. Defaults to the
     * working directory.
     */
    cwd?: string;
}

function workingDirectory(): string | undefined {
    try {
        return typeof process === 'undefined' ? undefined : process?.cwd?.();
    } catch {
        // The working directory may have been removed while the process was running.
        return undefined;
    }
}

function formatFrame(frame: string, directory?: string): string {
    const text = frame.trim().replace(/file:\/\/(?:\/(?=[a-z]:\/))?/i, '');
    if (!directory) {
        return text;
    }
    const index = text.replaceAll('\\', '/').indexOf(directory);
    // Keep paths outside the project even if they contain the directory name.
    if (index === 0 || (index > 0 && /[\s(@]/.test(text[index - 1]!))) {
        return text.slice(0, index) + text.slice(index + directory.length);
    }
    return text;
}

function formatCause(value: unknown): string {
    if (typeof value !== 'object') {
        return String(value);
    }
    try {
        const format =
            typeof process === 'undefined'
                ? undefined
                : process?.getBuiltinModule?.('util')?.format;
        return format ? format(value) : JSON.stringify(value);
    } catch {
        return '[Unserializable cause]';
    }
}

/**
 * Render error messages, stack frames and nested causes without changing the
 * original errors.
 */
export function formatError(
    error: Error,
    { basic = false, stack = true, cwd }: ErrorFormatOptions = {},
): string {
    const base = stack ? (cwd ?? workingDirectory()) : undefined;
    const directory = base
        ? base.replaceAll('\\', '/').replace(/\/?$/, '/')
        : undefined;
    const seen = new Set<Error>();
    let text = '';
    let indent = '';
    let current = error;
    while (!seen.has(current)) {
        seen.add(current);
        const { message } = current;
        text += message;
        const frames = stack ? current.stack?.split(/\r?\n/) : undefined;
        if (frames?.[0]) {
            // Browser stacks can start directly with a frame, without a name or message.
            const header =
                frames[0] === current.name ||
                frames[0].startsWith(current.name + ':');
            const start = header ? message.split('\n').length : 0;
            for (let index = start; index < frames.length; index++) {
                const gap = !basic && index === start ? '\n\n' : '\n';
                text +=
                    gap +
                    indent +
                    (basic ? '  ' : '    ') +
                    formatFrame(frames[index]!, directory);
            }
        }
        const { cause } = current;
        if (cause === null || cause === undefined) {
            return text;
        }
        indent += '  ';
        text += '\n\n' + indent + '[cause]: ';
        if (!(cause instanceof Error)) {
            return text + formatCause(cause);
        }
        current = cause;
    }
    return text + '[Circular]';
}
