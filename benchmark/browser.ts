import {
    configureSync,
    getConsoleSink,
    getLogger,
    jsonLinesFormatter,
} from '@logtape/logtape';
import { createConsola, LogLevels } from 'consola';
import createDebug from 'debug';
import loglevel from 'loglevel';
import pino from 'pino';
import { Logger } from 'tslog';

import { createLogger } from '../src/index.ts';
import { createJsonReporter } from '../src/json.ts';
import type { Candidate, Consumer } from './workloads.ts';

const consoleScenarios = ['filtered', 'console'] as const;
const allScenarios = [...consoleScenarios, 'structured'] as const;
const message = 'event %d';

function captureConsole(consume: Consumer): void {
    // Install the destination before creating loggers that bind native console methods.
    const capture = (...args: unknown[]) => consume(args);
    console.debug =
        console.info =
        console.log =
        console.warn =
        console.error =
            capture;
}

export const browserCandidates: readonly Candidate[] = [
    {
        name: 'zlog',
        scenarios: allScenarios,
        build(scenario, consume) {
            if (scenario === 'structured') {
                const logger = createLogger({
                    reporters: [createJsonReporter(consume)],
                });
                return (iteration) =>
                    logger.info('event', { iteration, service: 'api' });
            }
            captureConsole(consume);
            const logger = createLogger();
            if (scenario === 'filtered') {
                return (iteration) => logger.debug(message, iteration);
            }
            return (iteration) => logger.info(message, iteration);
        },
    },
    {
        name: 'consola',
        scenarios: consoleScenarios,
        build(scenario, consume) {
            captureConsole(consume);
            const logger = createConsola({
                level: LogLevels.info,
                throttle: 0,
            });
            if (scenario === 'filtered') {
                return (iteration) => logger.debug(message, iteration);
            }
            return (iteration) => logger.info(message, iteration);
        },
    },
    {
        name: 'pino',
        scenarios: consoleScenarios,
        build(scenario, consume) {
            if (typeof pino.destination === 'function') {
                throw new Error(
                    'The browser benchmark requires Pino’s browser entry',
                );
            }
            captureConsole(consume);
            const logger = pino({ level: 'info' });
            if (scenario === 'filtered') {
                return (iteration) => logger.debug(message, iteration);
            }
            return (iteration) => logger.info(message, iteration);
        },
    },
    {
        name: 'loglevel',
        scenarios: consoleScenarios,
        build(scenario, consume) {
            captureConsole(consume);
            const logger = loglevel.getLogger('benchmark');
            logger.setLevel('info', false);
            if (scenario === 'filtered') {
                return (iteration) => logger.debug(message, iteration);
            }
            return (iteration) => logger.info(message, iteration);
        },
    },
    {
        name: 'debug',
        scenarios: consoleScenarios,
        build(scenario, consume) {
            // Debug enables namespaces rather than severity levels.
            createDebug.enable(scenario === 'filtered' ? '' : 'benchmark');
            const logger = createDebug('benchmark');
            // Debug captures the native console at import time. Replace its sink afterwards.
            logger.log = (...args: unknown[]) => consume(args);
            return (iteration) => logger(message, iteration);
        },
    },
    {
        name: '@logtape/logtape',
        scenarios: allScenarios,
        build(scenario, consume) {
            captureConsole(consume);
            configureSync({
                reset: true,
                sinks: {
                    output:
                        scenario === 'structured'
                            ? (record) => consume(jsonLinesFormatter(record))
                            : getConsoleSink(),
                },
                loggers: [
                    { category: ['logtape', 'meta'], sinks: [] },
                    {
                        category: ['benchmark'],
                        lowestLevel: 'info',
                        sinks: ['output'],
                    },
                ],
            });
            const logger = getLogger(['benchmark']);
            if (scenario === 'structured') {
                return (iteration) =>
                    logger.info('event', { iteration, service: 'api' });
            }
            if (scenario === 'filtered') {
                return (iteration) => logger.debug`event ${iteration}`;
            }
            return (iteration) => logger.info`event ${iteration}`;
        },
    },
    {
        name: 'tslog',
        scenarios: allScenarios,
        build(scenario, consume) {
            if (scenario === 'structured') {
                console.log = consume;
                const logger = new Logger({
                    minLevel: 'INFO',
                    type: 'json',
                    stack: { capture: 'off' },
                });
                return (iteration) =>
                    logger.info({ iteration, service: 'api' }, 'event');
            }
            captureConsole(consume);
            const logger = new Logger({
                minLevel: 'INFO',
                stack: { capture: 'off' },
                pretty: { style: false },
            });
            if (scenario === 'filtered') {
                return (iteration) => logger.debug(message, iteration);
            }
            return (iteration) => logger.info(message, iteration);
        },
    },
];
