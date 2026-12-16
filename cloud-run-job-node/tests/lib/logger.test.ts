import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { createLogger } from '~/lib/logger';

////////////////////////////////////////////////////////////////////////////////

describe('createLogger', () => {
	let entries: Record<string, unknown>[];

	beforeEach(() => {
		entries = [];
		vi.spyOn(console, 'log').mockImplementation((line: string) => {
			entries.push(JSON.parse(line));
		});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	test('writes info logs as JSON with severity and message', () => {
		const logger = createLogger();

		logger.info('Job started');

		expect(entries).toEqual([{ severity: 'INFO', message: 'Job started' }]);
	});

	test('writes warn and error logs with their severities', () => {
		const logger = createLogger();

		logger.warn('Retrying task');
		logger.error('Task failed');

		expect(entries).toEqual([
			{ severity: 'WARNING', message: 'Retrying task' },
			{ severity: 'ERROR', message: 'Task failed' },
		]);
	});

	test('writes structured object messages with severity', () => {
		const logger = createLogger();

		logger.error({ message: 'Task failed', code: 'FIRESTORE_ERROR' });

		expect(entries).toEqual([
			{ severity: 'ERROR', message: 'Task failed', code: 'FIRESTORE_ERROR' },
		]);
	});

	test('serializes Error context with diagnostic details', () => {
		const logger = createLogger();
		const error = new Error('Task failed');

		logger.error('Job failed', { error });

		expect(entries[0].error).toEqual({
			name: 'Error',
			message: 'Task failed',
			stack: error.stack,
		});
	});

	test('adds persistent context to later log entries', () => {
		const logger = createLogger();

		logger.addContext({ taskIndex: '2', taskAttempt: '1' });
		logger.info('Task context attached');

		expect(entries).toEqual([
			{
				taskIndex: '2',
				taskAttempt: '1',
				severity: 'INFO',
				message: 'Task context attached',
			},
		]);
	});

	test('merges persistent and per-log context with per-log values winning', () => {
		const logger = createLogger();

		logger.addContext({ taskIndex: '2', source: 'job' });
		logger.error('Book processing failed', {
			bookId: 'book-1',
			source: 'processor',
		});

		expect(entries).toEqual([
			{
				taskIndex: '2',
				source: 'processor',
				bookId: 'book-1',
				severity: 'ERROR',
				message: 'Book processing failed',
			},
		]);
	});

	test('keeps context isolated between logger instances', () => {
		const firstLogger = createLogger();
		const secondLogger = createLogger();

		firstLogger.addContext({ taskIndex: '1' });
		firstLogger.info('First task');
		secondLogger.info('Second task');

		expect(entries).toEqual([
			{ taskIndex: '1', severity: 'INFO', message: 'First task' },
			{ severity: 'INFO', message: 'Second task' },
		]);
	});

	test('isolates context across concurrent withContext calls and addContext mutations', async () => {
		const logger = createLogger();

		await Promise.all([
			logger.withContext({ taskIndex: 0 }, async () => {
				await new Promise((resolve) => setTimeout(resolve, 10));
				logger.addContext({ bookId: 'book-a' });
				await Promise.resolve();
				logger.info('First task');
			}),
			logger.withContext({ taskIndex: 1 }, async () => {
				await Promise.resolve();
				logger.info('Second task');
			}),
		]);

		logger.info('Outside context');

		expect(entries).toContainEqual({
			taskIndex: 0,
			bookId: 'book-a',
			severity: 'INFO',
			message: 'First task',
		});
		expect(entries).toContainEqual({
			taskIndex: 1,
			severity: 'INFO',
			message: 'Second task',
		});
		expect(entries).toContainEqual({
			severity: 'INFO',
			message: 'Outside context',
		});
	});
});
