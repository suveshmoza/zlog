import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
// Remove old hashed chunks so repeated builds do not ship unused files.
rmSync(new URL('dist', root), { recursive: true, force: true });

const build = Bun.spawnSync(
    [
        process.execPath,
        'build',
        'src/index.ts',
        'src/reporters.ts',
        'src/console.ts',
        'src/fancy.ts',
        'src/json.ts',
        'src/levels.ts',
        'src/cli.ts',
        'src/errors.ts',
        '--target=browser',
        '--outdir=dist',
        '--splitting',
        '--dts',
        '--minify-whitespace',
        '--minify-syntax',
    ],
    { cwd: fileURLToPath(root), stdout: 'inherit', stderr: 'inherit' },
);

process.exitCode = build.exitCode;
