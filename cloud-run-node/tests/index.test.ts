import { Buffer } from 'node:buffer';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';

import type { Hono, MiddlewareHandler } from 'hono';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { Variables } from '~/types';

////////////////////////////////////////////////////////////////////////////////
// Mocks

let mockLoggerError = vi.fn();
let mockLoggerInfo = vi.fn();
let mockLoggerWarn = vi.fn();

vi.mock('~/lib/logger', () => ({
	loggerMiddleware: (): MiddlewareHandler => async (_c, next) => {
		await next();
	},
	logger: {
		addContext: vi.fn(),
		error: mockLoggerError,
		info: mockLoggerInfo,
		warn: mockLoggerWarn,
		withContext: vi.fn(async (_context, callback) => callback()),
	},
}));

let mockGetBooks = vi.fn();
let mockCreateBook = vi.fn();
let mockGetBook = vi.fn();
let mockUpdateBook = vi.fn();
let mockDeleteBook = vi.fn();

vi.mock('~/adapters/firestore', () => ({
	Firestore: {
		getBooks: mockGetBooks,
		createBook: mockCreateBook,
		getBook: mockGetBook,
		updateBook: mockUpdateBook,
		deleteBook: mockDeleteBook,
	},
}));

let mockServerClose = vi.fn();
let mockServe = vi.fn(() => ({ close: mockServerClose }));

vi.mock('@hono/node-server', () => ({ serve: mockServe }));

let mockShutdownTracing = vi.fn();

vi.mock('~/lib/trace', async (importOriginal) => {
	let actual = await importOriginal<typeof import('~/lib/trace')>();
	return { ...actual, shutdownTracing: mockShutdownTracing };
});

////////////////////////////////////////////////////////////////////////////////
// Tests

describe('build()', () => {
	let app: Hono<{ Variables: Variables }>;

	beforeEach(async () => {
		vi.clearAllMocks();
		vi.stubEnv('GOOGLE_CLOUD_PROJECT', 'test-project');
		let { build } = await import('~/index');
		app = build();
	});

	afterEach(() => {
		vi.resetAllMocks();
		vi.unstubAllEnvs();
	});

	test('responds to healthcheck route with ok payload', async () => {
		let response = await app.request('/');

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ message: 'ok' });
	});

	test('applies secure headers and etag middleware', async () => {
		let response = await app.request('/');

		expect(response.headers.get('x-content-type-options')).toBe('nosniff');
		expect(response.headers.get('strict-transport-security')).toBeTruthy();
		expect(response.headers.get('etag')).toBeTruthy();
	});

	test('sets wildcard CORS header without Vary: Origin on cross-origin requests', async () => {
		let response = await app.request('/', {
			headers: { origin: 'https://example.com' },
		});

		expect(response.headers.get('access-control-allow-origin')).toBe('*');
		let vary = response.headers
			.get('vary')
			?.split(',')
			.map((value) => value.trim());
		expect(vary).not.toContain('Origin');
	});

	test('responds to CORS preflight OPTIONS requests with 204', async () => {
		let response = await app.request('/v1/books', {
			method: 'OPTIONS',
			headers: {
				origin: 'https://example.com',
				'access-control-request-method': 'POST',
				'access-control-request-headers': 'content-type',
			},
		});

		expect(response.status).toBe(204);
		expect(response.headers.get('access-control-allow-origin')).toBe('*');
		expect(response.headers.get('access-control-allow-methods')).toContain(
			'POST',
		);
		expect(response.headers.get('access-control-allow-headers')).toBe(
			'content-type',
		);
	});

	test('retains CORS and standard headers on 304 Not Modified responses', async () => {
		mockGetBooks.mockResolvedValue([]);

		let first = await app.request('/v1/books', {
			headers: { origin: 'https://example.com' },
		});
		let etag = first.headers.get('etag');
		let cacheControl = first.headers.get('cache-control');
		let vary = first.headers.get('vary');

		expect(first.status).toBe(200);
		expect(etag).toBeTruthy();
		expect(cacheControl).toBeTruthy();
		expect(vary).toBeTruthy();

		let second = await app.request('/v1/books', {
			headers: {
				origin: 'https://example.com',
				'if-none-match': etag as string,
			},
		});

		expect(second.status).toBe(304);
		expect(await second.text()).toBe('');
		expect(second.headers.get('access-control-allow-origin')).toBe('*');
		expect(second.headers.get('etag')).toBe(etag);
		expect(second.headers.get('cache-control')).toBe(cacheControl);
		expect(second.headers.get('vary')).toBe(vary);
	});

	test('compress middleware returns gzipped responses when requested', async () => {
		let response = await app.request('/', {
			headers: { 'accept-encoding': 'gzip' },
		});

		let encoding = response.headers.get('content-encoding');
		expect(['gzip', 'br']).toContain(encoding);

		let buffer = Buffer.from(await response.arrayBuffer());
		let decompressed =
			encoding === 'br'
				? brotliDecompressSync(buffer).toString('utf-8')
				: gunzipSync(buffer).toString('utf-8');
		expect(JSON.parse(decompressed)).toEqual({ message: 'ok' });
	});

	test('global error handler logs http exceptions with trace context', async () => {
		mockGetBook.mockResolvedValueOnce(null);

		let response = await app.request('/v1/books/missing', {
			headers: {
				origin: 'https://example.com',
				traceparent: '00-1234567890abcdef1234567890abcdef-fedcba0987654321-01',
			},
		});

		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({
			code: 'NOT_FOUND',
			message: "Book with ID 'missing' not found",
		});
		expect(mockLoggerError).toHaveBeenCalledTimes(1);
		expect(mockLoggerError).toHaveBeenCalledWith({
			code: 'NOT_FOUND',
			message: "Book with ID 'missing' not found",
		});
	});

	test('returns 400 for malformed JSON request bodies', async () => {
		let response = await app.request('/v1/books', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: '{invalid',
		});

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({
			code: 'BAD_REQUEST',
			message: 'Malformed JSON in request body',
		});
	});
});

describe('start()', () => {
	let processOnSpy: ReturnType<typeof vi.spyOn>;
	let processExitSpy: ReturnType<typeof vi.spyOn>;
	let signalHandlers: Map<string, () => Promise<void>>;

	beforeEach(async () => {
		vi.clearAllMocks();
		signalHandlers = new Map();
		processOnSpy = vi
			.spyOn(process, 'on')
			.mockImplementation((event, handler) => {
				signalHandlers.set(event as string, handler as () => Promise<void>);
				return process;
			});
		processExitSpy = vi
			.spyOn(process, 'exit')
			.mockImplementation(() => undefined as never);

		let { start } = await import('~/index');
		await start();
	});

	afterEach(() => {
		vi.resetAllMocks();
	});

	test('logs server startup and registers SIGTERM and SIGINT handlers', () => {
		expect(mockLoggerInfo).toHaveBeenCalledWith(
			'Server running at 0.0.0.0:3000',
		);
		expect(processOnSpy).toHaveBeenCalledWith('SIGTERM', expect.any(Function));
		expect(processOnSpy).toHaveBeenCalledWith('SIGINT', expect.any(Function));
	});

	test.each(['SIGTERM', 'SIGINT'])(
		'flushes traces and closes the server on %s',
		async (signal) => {
			let handler = signalHandlers.get(signal);
			expect(handler).toBeDefined();

			await handler?.();

			expect(mockServerClose).toHaveBeenCalledTimes(1);
			expect(mockShutdownTracing).toHaveBeenCalledTimes(1);
			expect(processExitSpy).toHaveBeenCalledWith(0);
		},
	);

	test('still exits if flushing traces fails during shutdown', async () => {
		mockShutdownTracing.mockRejectedValueOnce(new Error('export failed'));

		await signalHandlers.get('SIGTERM')?.();

		expect(mockLoggerError).toHaveBeenCalledWith(
			'Error flushing traces during shutdown',
			{ error: 'export failed' },
		);
		expect(processExitSpy).toHaveBeenCalledWith(0);
	});

	test('only shuts down once for repeated signals', async () => {
		let handler = signalHandlers.get('SIGTERM');

		await handler?.();
		await handler?.();

		expect(mockShutdownTracing).toHaveBeenCalledTimes(1);
	});
});
