import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const budgetBytes = 3 * 1024;
const entry = readFileSync(new URL('../dist/index.js', import.meta.url));
assert(entry.length > 0, 'The entry point must contain at least one byte');
const compressedSizeBytes = gzipSync(entry, { level: 9 }).length;

console.log(
    `zlog entry is ${compressedSizeBytes.toLocaleString('en-US')} bytes gzipped ` +
        `(budget ${budgetBytes.toLocaleString('en-US')}).`,
);
if (compressedSizeBytes > budgetBytes) {
    process.exitCode = 1;
}
