import {
	context as otelContext,
	propagation as otelPropagation,
	trace as otelTrace,
} from '@opentelemetry/api';
import { Hono } from 'hono';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { Variables } from '~/types';

////////////////////////////////////////////////////////////////////////////////

describe('trace', () => {
	let logger: typeof import('~/lib/logger').logger;
	let trace: typeof import('~/lib/trace').trace;
	let traceMiddleware: typeof import('~/lib/trace').traceMiddleware;
	let tracer: typeof import('~/lib/trace').tracer;
	let SpanStatusCode: typeof import('~/lib/trace').SpanStatusCode;
	let parseLegacyTraceContext: typeof import('~/lib/trace').parseLegacyTraceContext;

	/**
	 * Creates a Hono app with `traceMiddleware` attached.
	 */
	function createApp(projectId: string | null = 'test-project-id') {
		let app = new Hono<{ Variables: Variables }>();
		app.use(traceMiddleware(projectId ? { projectId } : {}));
		return app;
	}

	/**
	 * Sends a traced `GET /` request and returns trace ID and sampling.
	 */
	async function requestTrace(headers?: Record<string, string>) {
		let app = createApp();
		app.get('/', (c) =>
			c.json({
				id: c.get('traceId'),
				sampled: Boolean(
					(trace.getActiveSpan()?.spanContext().traceFlags ?? 0) & 1,
				),
			}),
		);
		let res = await app.request('/', headers ? { headers } : undefined);
		return (await res.json()) as { id: string; sampled: boolean };
	}

	/**
	 * Registers middleware to spy on active request span methods.
	 */
	function spyOnActiveSpan(app: Hono<{ Variables: Variables }>) {
		let spies = {
			updateName: undefined as ReturnType<typeof vi.spyOn> | undefined,
			setAttribute: undefined as ReturnType<typeof vi.spyOn> | undefined,
			recordException: undefined as ReturnType<typeof vi.spyOn> | undefined,
			setStatus: undefined as ReturnType<typeof vi.spyOn> | undefined,
		};
		app.use(async (_c, next) => {
			let active = trace.getActiveSpan()!;
			spies.updateName = vi.spyOn(active, 'updateName');
			spies.setAttribute = vi.spyOn(active, 'setAttribute');
			spies.recordException = vi.spyOn(active, 'recordException');
			spies.setStatus = vi.spyOn(active, 'setStatus');
			await next();
		});
		return spies;
	}

	beforeEach(async () => {
		vi.unstubAllEnvs();
		vi.resetModules();
		logger = (await import('~/lib/logger')).logger;
		let traceModule = await import('~/lib/trace');
		trace = traceModule.trace;
		traceMiddleware = traceModule.traceMiddleware;
		tracer = traceModule.tracer;
		SpanStatusCode = traceModule.SpanStatusCode;
		parseLegacyTraceContext = traceModule.parseLegacyTraceContext;
	});

	test('creates an active server span for the request', async () => {
		let app = createApp();
		app.get('/', (c) =>
			c.json({
				activeSpanId: trace.getActiveSpan()?.spanContext().spanId,
				spanId: c.get('spanId'),
				traceId: c.get('traceId'),
			}),
		);

		let res = await app.request('/');
		let body = (await res.json()) as {
			activeSpanId: string;
			spanId: string;
			traceId: string;
		};

		expect(body.spanId).toMatch(/^[\da-f]{16}$/);
		expect(body.activeSpanId).toBe(body.spanId);
		expect(body.traceId).toMatch(
			/^projects\/test-project-id\/traces\/[\da-f]{32}$/,
		);
	});

	test('uses W3C traceparent as parent context', async () => {
		let body = await requestTrace({
			traceparent: '00-1234567890abcdef1234567890abcdef-fedcba0987654321-01',
		});

		expect(body.id).toBe(
			'projects/test-project-id/traces/1234567890abcdef1234567890abcdef',
		);
	});

	test('uses X-Cloud-Trace-Context when traceparent is unavailable', async () => {
		let body = await requestTrace({
			'x-cloud-trace-context': '1234567890abcdef1234567890abcdef/42;o=1',
		});

		expect(body).toStrictEqual({
			id: 'projects/test-project-id/traces/1234567890abcdef1234567890abcdef',
			sampled: true,
		});
	});

	test('preserves unsampled legacy trace context', async () => {
		let body = await requestTrace({
			'x-cloud-trace-context': '1234567890abcdef1234567890abcdef/42;o=0',
		});

		expect(body).toStrictEqual({
			id: 'projects/test-project-id/traces/1234567890abcdef1234567890abcdef',
			sampled: false,
		});
	});

	test('prefers traceparent over X-Cloud-Trace-Context', async () => {
		let body = await requestTrace({
			traceparent: '00-fedcba0987654321fedcba0987654321-1234567890abcdef-00',
			'x-cloud-trace-context': '1234567890abcdef1234567890abcdef/42;o=1',
		});

		expect(body.id).toBe(
			'projects/test-project-id/traces/fedcba0987654321fedcba0987654321',
		);
	});

	test('preserves an unsampled traceparent over a sampled legacy header', async () => {
		let body = await requestTrace({
			traceparent: '00-fedcba0987654321fedcba0987654321-1234567890abcdef-00',
			'x-cloud-trace-context': '1234567890abcdef1234567890abcdef/42;o=1',
		});

		expect(body).toStrictEqual({
			id: 'projects/test-project-id/traces/fedcba0987654321fedcba0987654321',
			sampled: false,
		});
	});

	test('falls back to legacy context when traceparent is malformed', async () => {
		let body = await requestTrace({
			traceparent: 'malformed',
			'x-cloud-trace-context': '1234567890abcdef1234567890abcdef/42;o=1',
		});

		expect(body.id).toBe(
			'projects/test-project-id/traces/1234567890abcdef1234567890abcdef',
		);
	});

	test('parses legacy trace and span IDs using OpenTelemetry formats', () => {
		expect(
			parseLegacyTraceContext('ABCDEFABCDEFABCDEFABCDEFABCDEFAB/1;o=1'),
		).toEqual({
			traceId: 'abcdefabcdefabcdefabcdefabcdefab',
			spanId: '0000000000000001',
			traceFlags: 1,
			isRemote: true,
		});

		expect(
			parseLegacyTraceContext(
				'1234567890abcdef1234567890abcdef/18446744073709551615',
			),
		).toEqual({
			traceId: '1234567890abcdef1234567890abcdef',
			spanId: 'ffffffffffffffff',
			traceFlags: 0,
			isRemote: true,
		});
	});

	test.each([
		'',
		'1234567890abcdef1234567890abcde/1;o=1',
		'00000000000000000000000000000000/1;o=1',
		'1234567890abcdef1234567890abcdef/0;o=1',
		'1234567890abcdef1234567890abcdef/18446744073709551616;o=1',
		'1234567890abcdef1234567890abcdef/not-a-number;o=1',
		'1234567890abcdef1234567890abcdef;o=1',
	])('ignores invalid legacy trace context: %s', (header) => {
		expect(parseLegacyTraceContext(header)).toBeUndefined();
	});

	test('omits trace id when project id is unavailable', async () => {
		vi.stubEnv('GOOGLE_CLOUD_PROJECT', '');

		let app = createApp(null);
		app.get('/', (c) => c.json({ id: c.get('traceId') ?? null }));

		let res = await app.request('/');
		expect(await res.json()).toStrictEqual({ id: null });
	});

	test('keeps manually created child spans active inside startActiveSpan', async () => {
		let app = createApp();
		app.get('/', async () => {
			let result = await tracer.startActiveSpan(
				'child.operation',
				async (span) => {
					await Promise.resolve();
					let activeSpanId = trace.getActiveSpan()?.spanContext().spanId;
					span.end();
					return { activeSpanId, childSpanId: span.spanContext().spanId };
				},
			);
			return Response.json(result);
		});

		let res = await app.request('/');
		let body = (await res.json()) as {
			activeSpanId: string;
			childSpanId: string;
		};

		expect(body.activeSpanId).toBe(body.childSpanId);
	});

	test('renames span to "{method} {route}" using the matched route template', async () => {
		let app = createApp();
		let spies = spyOnActiveSpan(app);
		app.get('/v1/books/:id', (c) => c.json({ id: c.req.param('id') }));

		let res = await app.request('/v1/books/abc-123');

		expect(res.status).toBe(200);
		expect(spies.updateName).toHaveBeenCalledWith('GET /v1/books/:id');
	});

	test('sets http.route attribute using the matched route template', async () => {
		let app = createApp();
		let spies = spyOnActiveSpan(app);
		app.get('/v1/books/:id', (c) => c.json({ id: c.req.param('id') }));

		await app.request('/v1/books/abc-123');

		expect(spies.setAttribute).toHaveBeenCalledWith(
			'http.route',
			'/v1/books/:id',
		);
	});

	test('records exceptions caught by a global onError handler on the span', async () => {
		let app = createApp();
		let spies = spyOnActiveSpan(app);
		let thrownError = new Error('boom');
		app.get('/boom', () => {
			throw thrownError;
		});
		app.onError((err, c) => c.json({ message: err.message }, 500));

		let res = await app.request('/boom');

		expect(res.status).toBe(500);
		expect(spies.recordException).toHaveBeenCalledWith(thrownError);
		expect(spies.setStatus).toHaveBeenCalledWith({
			code: SpanStatusCode.ERROR,
		});
	});

	test('does not record an exception when there is none', async () => {
		let app = createApp();
		let spies = spyOnActiveSpan(app);
		app.get('/', (c) => c.json({ message: 'ok' }));

		let res = await app.request('/');

		expect(res.status).toBe(200);
		expect(spies.recordException).not.toHaveBeenCalled();
	});

	test('does not mark the span as errored for expected 4xx client errors', async () => {
		let app = createApp();
		let spies = spyOnActiveSpan(app);
		app.get('/missing', () => {
			throw new Error('not found');
		});
		app.onError((err, c) => c.json({ message: err.message }, 404));

		let res = await app.request('/missing');

		expect(res.status).toBe(404);
		expect(spies.recordException).not.toHaveBeenCalled();
		expect(spies.setStatus).not.toHaveBeenCalled();
	});

	test('marks the span as errored for 5xx responses without a thrown error', async () => {
		let app = createApp();
		let spies = spyOnActiveSpan(app);
		app.get('/', (c) => c.json({ message: 'error' }, 503));

		let res = await app.request('/');

		expect(res.status).toBe(503);
		expect(spies.setStatus).toHaveBeenCalledWith({
			code: SpanStatusCode.ERROR,
		});
	});

	test('adds trace id to logger context for the request', async () => {
		let consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
		let app = new Hono<{ Variables: Variables }>();
		app.use(async (_c, next) => {
			await logger.withContext({}, next);
		});
		app.use(traceMiddleware({ projectId: 'test-project-id' }));
		app.get('/', () => {
			logger.info('Request handled');
			return Response.json({ message: 'ok' });
		});

		await app.request('/', {
			headers: {
				traceparent: '00-1234567890abcdef1234567890abcdef-fedcba0987654321-01',
			},
		});

		expect(JSON.parse(consoleSpy.mock.calls[0][0])).toEqual({
			'logging.googleapis.com/spanId': expect.stringMatching(/^[\da-f]{16}$/),
			'logging.googleapis.com/trace':
				'projects/test-project-id/traces/1234567890abcdef1234567890abcdef',
			'logging.googleapis.com/trace_sampled': true,
			severity: 'INFO',
			message: 'Request handled',
		});

		consoleSpy.mockRestore();
	});
});

describe('shutdownTracing', () => {
	beforeEach(() => {
		vi.unstubAllEnvs();
		vi.resetModules();
		// Disable OTel globals so re-importing `~/lib/trace` registers
		// a fresh provider and exporter for each test.
		otelContext.disable();
		otelPropagation.disable();
		otelTrace.disable();
	});

	test('flushes spans buffered in the BatchSpanProcessor before resolving', async () => {
		vi.stubEnv('OTEL_TRACES_EXPORTER', 'console');
		let consoleSpy = vi.spyOn(console, 'dir').mockImplementation(() => {});

		let { shutdownTracing, tracer } = await import('~/lib/trace');

		let span = tracer.startSpan('unflushed.span');
		span.end();

		// BatchSpanProcessor buffers spans until its export interval or flush.
		expect(consoleSpy).not.toHaveBeenCalled();

		await shutdownTracing();

		expect(consoleSpy).toHaveBeenCalledWith(
			expect.objectContaining({ name: 'unflushed.span' }),
			expect.anything(),
		);

		consoleSpy.mockRestore();
	});

	test('does not export spans when tracing is disabled', async () => {
		vi.stubEnv('OTEL_TRACES_EXPORTER', 'none');
		let consoleSpy = vi.spyOn(console, 'dir').mockImplementation(() => {});

		let { shutdownTracing, tracer } = await import('~/lib/trace');

		let span = tracer.startSpan('disabled.span');
		span.end();
		await shutdownTracing();

		expect(consoleSpy).not.toHaveBeenCalled();
		consoleSpy.mockRestore();
	});
});
