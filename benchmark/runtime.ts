import { Writable } from 'node:stream';

import {
    configureSync,
    getConsoleSink,
    getJsonLinesFormatter,
    getLogger,
    resetSync,
} from '@logtape/logtape';
import { createConsola } from 'consola/basic';
import createDebug from 'debug';
import loglevel from 'loglevel';
import pino from 'pino';
import { Logger as TsLogger } from 'tslog';

import { createFancyReporter } from '../src/fancy.ts';
import { createLogger } from '../src/index.ts';
import { createJsonReporter } from '../src/json.ts';
import type { Candidate, Consumer, Scenario } from './workloads.ts';

interface LevelLogger {
    debug(message: string, index: number): unknown;
    info(message: string, index: number): unknown;
}

const message = 'event %d';

function levelCall(
    logger: LevelLogger,
    scenario: Scenario,
): (index: number) => void {
    if (scenario === 'filtered') {
        return (index) => {
            logger.debug(message, index);
        };
    }
    return (index) => {
        logger.info(message, index);
    };
}

function memoryConsole(consume: Consumer) {
    const write = (...values: unknown[]) => consume(values);
    return {
        log: write,
        trace: write,
        debug: write,
        info: write,
        warn: write,
        error: write,
    };
}

function memoryStream(consume: Consumer): Writable {
    return new Writable({
        decodeStrings: false,
        write(value: string, _encoding, done) {
            consume(value);
            done();
        },
    });
}

function buildZlog(scenario: Scenario, consume: Consumer) {
    if (scenario === 'structured') {
        const logger = createLogger({
            reporters: [createJsonReporter(consume)],
        });
        return (iteration: number) => {
            logger.info('event', { iteration, service: 'api' });
        };
    }
    const reporter = createFancyReporter(memoryConsole(consume), {
        color: false,
    });
    return levelCall(
        createLogger({ level: 'info', reporters: [reporter] }),
        scenario,
    );
}

function buildConsola(scenario: Scenario, consume: Consumer) {
    // BasicReporter also accepts streams with no TTY column count.
    const stream = memoryStream(consume) as NodeJS.WriteStream;
    const logger = createConsola({
        level: 3,
        throttle: 0,
        stdout: stream,
        stderr: stream,
        formatOptions: { colors: false, date: false },
    });
    return levelCall(logger, scenario);
}

function buildPino(scenario: Scenario, consume: Consumer) {
    const logger = pino({ level: 'info' }, { write: consume });
    if (scenario === 'structured') {
        return (iteration: number) => {
            logger.info({ iteration, service: 'api' }, 'event');
        };
    }
    return levelCall(logger, scenario);
}

function buildLogLevel(scenario: Scenario, consume: Consumer) {
    const logger = loglevel.getLogger('zlog benchmark');
    const write = memoryConsole(consume).info;
    logger.methodFactory = () => write;
    logger.setLevel('info', false);
    return levelCall(logger, scenario);
}

function buildDebug(scenario: Scenario, consume: Consumer) {
    createDebug.enable(scenario === 'filtered' ? '' : 'bench');
    const logger = createDebug('bench');
    logger.log = memoryConsole(consume).log;
    return (index: number) => {
        logger(message, index);
    };
}

function buildTslog(scenario: Scenario, consume: Consumer) {
    const logger = new TsLogger({
        type: 'hidden',
        minLevel: 'INFO',
        stack: { capture: 'off' },
        pretty: { style: false },
    });
    logger.attachTransport({
        format: scenario === 'structured' ? 'json' : 'pretty',
        write(_record, line) {
            consume(line);
        },
    });
    if (scenario === 'structured') {
        return (iteration: number) => {
            logger.info('event', { iteration, service: 'api' });
        };
    }
    return levelCall(logger, scenario);
}

function buildLogTape(scenario: Scenario, consume: Consumer) {
    const formatJson = getJsonLinesFormatter();
    const sink =
        scenario === 'structured'
            ? (record: Parameters<typeof formatJson>[0]) =>
                  consume(formatJson(record))
            : getConsoleSink({
                  console: { ...console, ...memoryConsole(consume) },
              });
    resetSync();
    configureSync({
        sinks: { memory: sink },
        loggers: [
            { category: ['bench'], lowestLevel: 'info', sinks: ['memory'] },
            { category: ['logtape', 'meta'], lowestLevel: 'error', sinks: [] },
        ],
    });
    const logger = getLogger(['bench']);
    if (scenario === 'structured') {
        return (iteration: number) => {
            logger.info('event', { iteration, service: 'api' });
        };
    }
    if (scenario === 'filtered') {
        return (index: number) => logger.debug`event ${index}`;
    }
    return (index: number) => logger.info`event ${index}`;
}

const allScenarios = ['filtered', 'console', 'structured'] as const;

export const runtimeCandidates: readonly Candidate[] = [
    { name: 'zlog', scenarios: allScenarios, build: buildZlog },
    {
        name: 'consola',
        scenarios: ['filtered', 'console'],
        build: buildConsola,
    },
    {
        name: 'pino',
        scenarios: ['filtered', 'structured'],
        build: buildPino,
    },
    {
        name: 'loglevel',
        scenarios: ['filtered', 'console'],
        build: buildLogLevel,
    },
    {
        name: 'debug',
        scenarios: ['filtered', 'console'],
        build: buildDebug,
    },
    { name: 'tslog', scenarios: allScenarios, build: buildTslog },
    {
        name: '@logtape/logtape',
        scenarios: allScenarios,
        build: buildLogTape,
    },
];
