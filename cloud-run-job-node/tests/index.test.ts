import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { main, run } from '~/index';

////////////////////////////////////////////////////////////////////////////////
// Mocks

const mocks = vi.hoisted(() => ({
	listBooks: vi.fn(),
	close: vi.fn(),
	withContext: vi.fn(
		(_context: Record<string, unknown>, callback: () => unknown) => callback(),
	),
	info: vi.fn(),
	warn: vi.fn(),
	error: vi.fn(),
}));

vi.mock('~/adapters/firestore', () => ({
	Firestore: {
		listBooks: mocks.listBooks,
		close: mocks.close,
	},
}));

vi.mock('~/lib/logger', () => ({
	logger: {
		withContext: mocks.withContext,
		info: mocks.info,
		warn: mocks.warn,
		error: mocks.error,
	},
}));

////////////////////////////////////////////////////////////////////////////////
// Tests

describe('Cloud Run job entrypoint', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.close.mockResolvedValue(undefined);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
		process.exitCode = undefined;
	});

	test('runs the job and closes Firestore', async () => {
		vi.stubEnv('CLOUD_RUN_TASK_INDEX', '2');
		vi.stubEnv('CLOUD_RUN_TASK_ATTEMPT', '1');
		mocks.listBooks.mockResolvedValue([
			{ id: 'book-1', title: 'Dune', author: 'Frank Herbert' },
			{ id: 'book-2', title: 'Neuromancer', author: 'William Gibson' },
		]);

		await main();

		expect(mocks.withContext).not.toHaveBeenCalled();
		expect(mocks.info).toHaveBeenNthCalledWith(1, 'Cloud Run job started');
		expect(mocks.info).toHaveBeenNthCalledWith(2, 'Cloud Run job finished', {
			processedBooks: 2,
		});
		expect(mocks.close).toHaveBeenCalledTimes(1);
	});

	test('closes Firestore when the job fails', async () => {
		const error = new Error('Firestore unavailable');
		mocks.listBooks.mockRejectedValue(error);

		await expect(main()).rejects.toThrow(error);

		expect(mocks.close).toHaveBeenCalledTimes(1);
	});

	test('logs failures and sets a non-zero exit code', async () => {
		vi.stubEnv('CLOUD_RUN_TASK_INDEX', '3');
		vi.stubEnv('CLOUD_RUN_TASK_ATTEMPT', '2');
		const error = new Error('Firestore unavailable');
		mocks.listBooks.mockRejectedValue(error);

		await run();

		expect(mocks.withContext).toHaveBeenCalledTimes(1);
		expect(mocks.withContext).toHaveBeenCalledWith(
			{ taskIndex: 3, taskAttempt: 2 },
			expect.any(Function),
		);
		expect(mocks.error).toHaveBeenCalledWith('Firestore unavailable', {
			error,
		});
		expect(process.exitCode).toBe(1);
	});

	test('closes Firestore and exits non-zero on SIGTERM', async () => {
		const onSpy = vi.spyOn(process, 'on').mockReturnThis();
		const offSpy = vi.spyOn(process, 'off').mockReturnThis();
		const exitSpy = vi
			.spyOn(process, 'exit')
			.mockImplementation(() => undefined as never);

		let resolveListBooks: ((books: never[]) => void) | undefined;
		mocks.listBooks.mockImplementation(
			() =>
				new Promise((resolve) => {
					resolveListBooks = resolve;
				}),
		);

		const runPromise = run();
		await Promise.resolve();

		const handler = onSpy.mock.calls.find(([sig]) => sig === 'SIGTERM')?.[1] as
			| ((signal: NodeJS.Signals) => Promise<void>)
			| undefined;
		expect(handler).toBeDefined();

		await handler?.('SIGTERM');
		await handler?.('SIGTERM');

		expect(mocks.warn).toHaveBeenCalledTimes(1);
		expect(mocks.warn).toHaveBeenCalledWith('Received SIGTERM, shutting down', {
			signal: 'SIGTERM',
		});
		expect(mocks.close).toHaveBeenCalledTimes(1);
		expect(exitSpy).toHaveBeenCalledWith(1);

		resolveListBooks?.([]);
		await runPromise;
		expect(offSpy).toHaveBeenCalledWith('SIGTERM', handler);
		expect(offSpy).toHaveBeenCalledWith('SIGINT', handler);
	});
});
