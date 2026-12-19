import type { ConsoleReporterOptions, ConsoleTarget } from './index.js';

type Environment = Readonly<Record<string, string | undefined>>;
type ColorMode = number | 'css';
type Stream = {
    isTTY?: boolean;
    getColorDepth?: () => number;
};

const plain = { stdout: 0, stderr: 0 };
const emptyEnv: Environment = Object.freeze({});

export function isCi(env: Environment): boolean {
    if (env.CI === 'false') {
        return false;
    }
    return Boolean(
        env.CI ||
        env.CONTINUOUS_INTEGRATION ||
        env.GITHUB_ACTIONS ||
        env.GITLAB_CI ||
        env.CIRCLECI ||
        env.TF_BUILD ||
        env.BUILDKITE ||
        env.CODEBUILD_BUILD_ARN ||
        (env.JENKINS_URL && env.BUILD_ID),
    );
}

function streamDepth(stream: Stream, forced: boolean, rgb: boolean): number {
    if (!forced && !stream.isTTY) {
        return 0;
    }
    if (rgb) {
        return 24;
    }
    const depth = stream.getColorDepth?.();
    if (!forced && depth === 1) {
        return 0;
    }
    return depth === 24 ? 24 : 4;
}

function readonlyEnv(env: Environment): Environment {
    if (env === emptyEnv) {
        return env;
    }
    const deny = () => false;
    return new Proxy(env, {
        set: deny,
        defineProperty: deny,
        deleteProperty: deny,
        setPrototypeOf: deny,
        preventExtensions: deny,
    });
}

export function resolveConsoleColor(
    options: ConsoleReporterOptions,
    target?: ConsoleTarget,
): { stdout: ColorMode; stderr: ColorMode } {
    if (options.color === false) {
        return plain;
    }
    const runtime = processRuntime();
    const env = runtime?.env ?? emptyEnv;
    if (
        env.NO_COLOR ||
        env.NODE_ENV === 'test' ||
        env.NODE_TEST_CONTEXT ||
        isCi(env)
    ) {
        return plain;
    }

    const forceColor = env.FORCE_COLOR;
    const explicit = options.color === true;
    if (!explicit && (forceColor === '0' || forceColor === 'false')) {
        return plain;
    }

    const forced = explicit || forceColor !== undefined;
    const nativeConsole = target === undefined || target === globalThis.console;
    if (!forced && !nativeConsole) {
        return plain;
    }

    let stdout: ColorMode;
    let stderr: ColorMode;
    if (runtime) {
        if (!forced && env.TERM === 'dumb') {
            return plain;
        }
        const rgb = forceColor === '3';
        stdout = streamDepth(runtime.stdout, forced, rgb);
        stderr = streamDepth(runtime.stderr, forced, rgb);
    } else if (typeof window !== 'undefined') {
        stdout = 'css';
        stderr = 'css';
    } else {
        return plain;
    }

    // Skip user checks when the reporter has already resolved to plain text.
    if (!stdout && !stderr) {
        return plain;
    }
    const checks = options.environment;
    if (checks?.isCI || checks?.isTest) {
        const view = readonlyEnv(env);
        if (checks.isCI?.(view) || checks.isTest?.(view)) {
            return plain;
        }
    }
    return { stdout, stderr };
}

function processRuntime(): typeof process | undefined {
    if (typeof process !== 'undefined' && process.versions?.node) {
        return process;
    }
    return undefined;
}
