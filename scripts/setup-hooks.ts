import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const git = Bun.which('git');

if (
    git &&
    existsSync(new URL('.git', root)) &&
    existsSync(new URL('.githooks/pre-commit', root))
) {
    const options = {
        cwd: fileURLToPath(root),
        stdout: 'ignore',
        stderr: 'inherit',
    } as const;
    const configured = Bun.spawnSync(
        [git, 'config', '--get', 'core.hooksPath'],
        options,
    );

    if (configured.exitCode === 1) {
        process.exitCode = Bun.spawnSync(
            [git, 'config', '--local', 'core.hooksPath', '.githooks'],
            options,
        ).exitCode;
    } else {
        process.exitCode = configured.exitCode;
    }
}
