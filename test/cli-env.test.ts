import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

function readLevels(env: Record<string, string>) {
    const result = spawnSync(
        process.execPath,
        [
            '--no-env-file',
            '--eval',
            `
        import { createLogger } from './src/cli.ts';
        const env = {level:'APP_LOG_LEVEL',debug:'VERBOSE',fallback:'warn'};
        createLogger({env:{level:'constructor',debug:'toString'},reporters:[]});
        const logger = createLogger({env,reporters:[]});
        const explicit = createLogger({level:'error',env,reporters:[]});
        const defaults = createLogger({reporters:[]});
        const enabled = createLogger({env:{},reporters:[]});
        process.env.APP_LOG_LEVEL='5';
        console.log([logger.child().level,explicit.level,defaults.level,enabled.level].join(','));
    `,
        ],
        { encoding: 'utf8', env, timeout: 3000 },
    );
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
}

test('reads opt-in numeric and named levels once with explicit values first', () => {
    assert.equal(
        readLevels({ APP_LOG_LEVEL: '0', ZLOG_LEVEL: 'debug', VERBOSE: 'yes' }),
        '0,0,3,4',
    );
    assert.equal(
        readLevels({ APP_LOG_LEVEL: 'silent', DEBUG: '1' }),
        '-Infinity,0,3,4',
    );
    assert.equal(
        readLevels({ APP_LOG_LEVEL: 'verbose', DEBUG: 'false' }),
        'Infinity,0,3,3',
    );
    assert.equal(
        readLevels({ APP_LOG_LEVEL: 'invalid', VERBOSE: 'true' }),
        '4,0,3,3',
    );
    assert.equal(readLevels({ VERBOSE: '0' }), '1,0,3,3');
});
