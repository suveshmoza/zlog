interface Entry {
    seen?: boolean;
    values?: Map<unknown, Entry>;
    references?: WeakMap<object, Entry>;
}

function child<Key>(
    entries: {
        get(key: Key): Entry | undefined;
        set(key: Key, value: Entry): void;
    },
    key: Key,
): Entry {
    let entry = entries.get(key);
    if (!entry) {
        entry = {};
        entries.set(key, entry);
    }
    return entry;
}

export function createOnceCache() {
    const types = new Map<string, Entry>();

    return {
        first(type: string, args: readonly unknown[]): boolean {
            // A path records argument boundaries. Weak edges let object payloads be collected.
            let entry = child(types, type);
            for (const arg of args) {
                if (
                    (typeof arg === 'object' && arg !== null) ||
                    typeof arg === 'function'
                ) {
                    entry = child((entry.references ??= new WeakMap()), arg);
                } else {
                    entry = child((entry.values ??= new Map()), arg);
                }
            }
            if (entry.seen) {
                return false;
            }
            entry.seen = true;
            return true;
        },
        reset(): void {
            types.clear();
        },
    };
}
