import type { LogRecord } from './index.js';

interface TypedRecord extends LogRecord {
    readonly type?: string;
    readonly message?: object;
}

function matches(previous: TypedRecord, next: TypedRecord): boolean {
    if (
        previous.type !== next.type ||
        previous.level !== next.level ||
        previous.message !== next.message ||
        previous.scope !== next.scope ||
        previous.context !== next.context ||
        previous.args.length !== next.args.length
    ) {
        return false;
    }
    for (let index = 0; index < previous.args.length; index++) {
        if (!Object.is(previous.args[index], next.args[index])) {
            return false;
        }
    }
    return true;
}

function summarize<R extends LogRecord>(last: R, hidden: number): R {
    if (hidden === 1) {
        return last;
    }
    const args = last.args.slice();
    const summary = `(repeated ${hidden} times)`;
    if (typeof args[0] === 'string') {
        // Keep the suffix after extra values without filling a missing placeholder.
        const slots =
            args.length > 1
                ? (args[0]
                      .match(/%[%sdifjoOc]/g)
                      ?.filter((token) => token !== '%%').length ?? 0)
                : 0;
        if (slots >= args.length - 1) {
            args[0] += ' ' + summary;
        } else {
            args.push(summary);
        }
    } else {
        args.push(summary);
    }
    return { ...last, args };
}

export function createThrottle<R extends LogRecord>(
    { interval, limit }: { interval: number; limit: number },
    write: (record: R) => void,
) {
    if (
        !Number.isInteger(interval) ||
        interval < 1 ||
        interval > 2_147_483_647
    ) {
        throw new RangeError(
            'Throttle interval must be between 1 and 2147483647 milliseconds',
        );
    }
    if (!Number.isSafeInteger(limit) || limit < 1) {
        throw new RangeError('Throttle limit must be a positive integer');
    }

    let last: R | undefined;
    let count = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function flush(): void {
        if (timer !== undefined) {
            clearTimeout(timer);
            timer = undefined;
        }
        const previous = last;
        const hidden = count - limit;
        // Clear state before invoking reporters, which may log or flush recursively.
        last = undefined;
        count = 0;
        if (previous && hidden > 0) {
            write(summarize(previous, hidden));
        }
    }

    function report(record: R): void {
        // A reporter can log during flush, starting another run.
        while (
            last &&
            (record.timestamp - last.timestamp >= interval ||
                record.timestamp < last.timestamp ||
                !matches(last, record))
        ) {
            flush();
        }
        last = record;
        if (++count <= limit) {
            write(record);
            return;
        }
        if (timer !== undefined) {
            clearTimeout(timer);
        }
        timer = setTimeout(flush, interval);
    }

    return { write: report, flush };
}
