import {
	afterEach,
	beforeEach,
	describe,
	expect,
	type MockInstance,
	test,
	vi,
} from 'vitest';

import { createLogger } from '~/lib/logger';

describe('Logger', () => {
	let consoleSpy: MockInstance<typeof console.log>;
	let logger: ReturnType<typeof createLogger>;

	beforeEach(() => {
		consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
		logger = createLogger();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	test.each([
		['info', 'INFO'],
		['warn', 'WARNING'],
		['error', 'ERROR'],
	] as const)('logger.%s logs with %s severity', (method, severity) => {
		logger[method]('Test message');

		expect(consoleSpy).toHaveBeenCalledWith(
			JSON.stringify({ severity, message: 'Test message' }),
		);
	});

	test('logs structured object messages', () => {
		let message = { message: 'Test message', foo: 'bar' };
		logger.error(message);

		expect(consoleSpy).toHaveBeenCalledWith(
			JSON.stringify({ severity: 'ERROR', ...message }),
		);
	});

	test('adds persistent context to later log entries', () => {
		logger.addContext({ 'logging.googleapis.com/trace': 'traceId' });
		logger.info('Test message');

		expect(consoleSpy).toHaveBeenCalledWith(
			JSON.stringify({
				'logging.googleapis.com/trace': 'traceId',
				severity: 'INFO',
				message: 'Test message',
			}),
		);
	});

	test('merges persistent and per-log context with per-log values winning', () => {
		logger.addContext({ requestId: 'request-1', source: 'middleware' });
		logger.error('Request failed', { code: 'NOT_FOUND', source: 'handler' });

		expect(consoleSpy).toHaveBeenCalledWith(
			JSON.stringify({
				requestId: 'request-1',
				source: 'handler',
				code: 'NOT_FOUND',
				severity: 'ERROR',
				message: 'Request failed',
			}),
		);
	});

	test('keeps context isolated between withContext calls', async () => {
		await logger.withContext({ requestId: 'first' }, async () => {
			logger.info('First request');
		});
		await logger.withContext({ requestId: 'second' }, async () => {
			logger.info('Second request');
		});

		expect(consoleSpy.mock.calls.map(([entry]) => JSON.parse(entry))).toEqual([
			{ requestId: 'first', severity: 'INFO', message: 'First request' },
			{ requestId: 'second', severity: 'INFO', message: 'Second request' },
		]);
	});

	test('preserves context across asynchronous work', async () => {
		await logger.withContext({ requestId: 'request-1' }, async () => {
			await Promise.resolve();
			logger.warn('Still handling request');
		});

		expect(JSON.parse(consoleSpy.mock.calls[0][0])).toEqual({
			requestId: 'request-1',
			severity: 'WARNING',
			message: 'Still handling request',
		});
	});
});
