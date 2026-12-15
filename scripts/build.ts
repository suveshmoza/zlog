const build = Bun.spawnSync(
    [
        process.execPath,
        'build',
        'src/index.ts',
        'src/console.ts',
        'src/fancy.ts',
        'src/json.ts',
        '--target=browser',
        '--outdir=dist',
        '--dts',
        '--minify-whitespace',
        '--minify-syntax',
    ],
    { stdout: 'inherit', stderr: 'inherit' },
);

process.exitCode = build.exitCode;
