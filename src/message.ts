/**
 * A single structured CLI argument. Additional fields are preserved for
 * reporters.
 */
export interface CliMessage {
    readonly message: string;
    readonly args?: readonly unknown[];
    readonly additional?: string | readonly string[];
    readonly [key: string]: unknown;
}

const accessor = Symbol('accessor');

function data(object: object, key: string): unknown {
    const descriptor = Object.getOwnPropertyDescriptor(object, key);
    if (descriptor) {
        return 'value' in descriptor ? descriptor.value : accessor;
    }
    return key in object ? accessor : undefined;
}

export function readMessage(args: readonly unknown[]) {
    const value = args[0];
    if (args.length !== 1 || !value || typeof value !== 'object') {
        return;
    }
    // Inspect plain data properties only. Never invoke a getter to classify a log.
    try {
        const prototype = Object.getPrototypeOf(value);
        if (prototype !== Object.prototype && prototype !== null) {
            return;
        }
        const text = data(value, 'message');
        if (typeof text !== 'string') {
            return;
        }
        const extra = data(value, 'additional');
        const values = data(value, 'args');
        if (
            (extra === undefined ||
                typeof extra === 'string' ||
                (Array.isArray(extra) &&
                    extra.every((item) => typeof item === 'string'))) &&
            (values === undefined || Array.isArray(values))
        ) {
            // Array elements and custom iterators can throw while copying format values.
            return {
                message: value as CliMessage,
                args: [text, ...(values ?? [])],
            };
        }
    } catch {
        // Inspection or argument iteration failed. Forward the original argument unchanged.
    }
}

export function withAdditional(
    args: readonly unknown[],
    lines: string,
): unknown[] {
    const text = String(args[0]);
    if (args.length === 1) {
        return [text + '\n' + lines];
    }

    // Keep additional lines out of the caller's format string. Escape missing
    // placeholders and give leftover values a slot before the final literal.
    let next = 1;
    let template = text.replace(/%[%sdifjoOc]/g, (token) => {
        if (token === '%%') {
            return token;
        }
        if (next === args.length) {
            return '%' + token;
        }
        next++;
        return token;
    });
    for (; next < args.length; next++) {
        template += typeof args[next] === 'string' ? ' %s' : ' %O';
    }
    return [template + '\n%s', ...args.slice(1), lines];
}
