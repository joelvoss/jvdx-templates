import { NextRequest, NextResponse } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiHandler, getHost } from '@/lib/api-handler';
import { log } from '@/lib/logger';

function makeNextRequest(
	method = 'GET',
	headers: Record<string, string> = {},
): NextRequest {
	return new NextRequest('https://example.com/api/books', {
		method,
		headers,
	});
}

describe('getHost', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
	});

	it('uses the host header and ignores spoofable x-forwarded-host', () => {
		expect(
			getHost(
				makeNextRequest('GET', {
					'x-forwarded-host': 'evil.example.com, proxy.internal',
					host: 'localhost:3000',
				}),
			),
		).toBe('localhost:3000');

		expect(
			getHost(
				makeNextRequest('GET', {
					'x-forwarded-host': 'evil.example.com',
				}),
			),
		).toBe('');
	});
});

describe('createApiHandler', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
	});

	it('enforces allowedMethods with 405 and Allow header', async () => {
		const inner = vi.fn(() => NextResponse.json({ ok: true }));
		const handler = createApiHandler(inner, {
			allowedMethods: ['GET', 'POST'],
		});

		const res = await handler(makeNextRequest('DELETE'), {});
		expect(res.status).toBe(405);
		expect(res.headers.get('Allow')).toBe('GET, POST');
		expect(inner).not.toHaveBeenCalled();
	});

	it('enforces CSRF for unsafe methods and ignores x-forwarded-host spoofing', async () => {
		const inner = vi.fn(() => NextResponse.json({ ok: true }));
		const handler = createApiHandler(inner, {
			allowedMethods: ['GET', 'POST'],
		});

		const blocked = await handler(
			makeNextRequest('POST', {
				'sec-fetch-site': 'cross-site',
			}),
			{},
		);
		expect(blocked.status).toBe(403);
		expect(inner).not.toHaveBeenCalled();

		const spoofedForwarded = await handler(
			makeNextRequest('POST', {
				origin: 'https://evil.example.com',
				'x-forwarded-host': 'evil.example.com',
				host: 'app.example.com',
			}),
			{},
		);
		expect(spoofedForwarded.status).toBe(403);
		expect(inner).not.toHaveBeenCalled();

		const matchingHost = await handler(
			makeNextRequest('POST', {
				origin: 'https://app.example.com',
				'x-forwarded-host': 'evil.example.com',
				host: 'app.example.com',
			}),
			{},
		);
		expect(matchingHost.status).toBe(200);
		expect(inner).toHaveBeenCalledTimes(1);
	});

	it('rejects missing host header even for scheme-only origins', async () => {
		const inner = vi.fn(() => NextResponse.json({ ok: true }));
		const handler = createApiHandler(inner, {
			allowedMethods: ['POST'],
		});

		const res = await handler(
			makeNextRequest('POST', { origin: 'file:///a' }),
			{},
		);
		expect(res.status).toBe(403);
		expect(inner).not.toHaveBeenCalled();
	});

	it('allows cross-origin mutations when csrf is disabled with CORS', async () => {
		const inner = vi.fn(() => NextResponse.json({ ok: true }));
		const handler = createApiHandler(inner, {
			allowedMethods: ['POST'],
			csrf: false,
			cors: {
				origin: ['https://allowed.example'],
				allowedHeaders: ['Content-Type'],
				credentials: true,
			},
		});

		const res = await handler(
			makeNextRequest('POST', {
				origin: 'https://allowed.example',
				'sec-fetch-site': 'cross-site',
			}),
			{},
		);
		expect(res.status).toBe(200);
		expect(res.headers.get('Access-Control-Allow-Origin')).toBe(
			'https://allowed.example',
		);
		expect(res.headers.get('Access-Control-Allow-Credentials')).toBe('true');
		expect(res.headers.get('Vary')).toBe('Origin');
		expect(inner).toHaveBeenCalledTimes(1);
	});

	it('correlates handler logs with GCP trace headers', async () => {
		vi.stubEnv('GOOGLE_CLOUD_PROJECT', 'my-project');
		const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

		const handler = createApiHandler(
			() => {
				log.info('handled api request');
				return NextResponse.json({ ok: true });
			},
			{ allowedMethods: ['GET'] },
		);

		const res = await handler(
			makeNextRequest('GET', {
				traceparent: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
			}),
			{},
		);
		expect(res.status).toBe(200);
		expect(JSON.parse(consoleSpy.mock.calls[0][0])).toEqual({
			'logging.googleapis.com/trace':
				'projects/my-project/traces/0af7651916cd43dd8448eb211c80319c',
			'logging.googleapis.com/spanId': 'b7ad6b7169203331',
			'logging.googleapis.com/trace_sampled': true,
			severity: 'INFO',
			message: 'handled api request',
		});
	});

	it('handles CORS headers and OPTIONS preflight requests', async () => {
		const inner = vi.fn(() => NextResponse.json({ ok: true }));
		const handler = createApiHandler(inner, {
			allowedMethods: ['GET', 'POST'],
			cors: {
				origin: ['https://allowed.example'],
				allowedHeaders: ['Content-Type'],
				credentials: true,
			},
		});

		const preflight = await handler(
			makeNextRequest('OPTIONS', {
				origin: 'https://allowed.example',
			}),
			{},
		);
		expect(preflight.status).toBe(204);
		expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(
			'https://allowed.example',
		);
		expect(preflight.headers.get('Access-Control-Allow-Credentials')).toBe(
			'true',
		);
		expect(preflight.headers.get('Access-Control-Allow-Methods')).toBe(
			'GET, POST',
		);
		expect(preflight.headers.get('Access-Control-Allow-Headers')).toBe(
			'Content-Type',
		);
		expect(inner).not.toHaveBeenCalled();

		const getRes = await handler(
			makeNextRequest('GET', { origin: 'https://allowed.example' }),
			{},
		);
		expect(getRes.status).toBe(200);
		expect(getRes.headers.get('Access-Control-Allow-Origin')).toBe(
			'https://allowed.example',
		);
		expect(getRes.headers.get('Vary')).toBe('Origin');
	});

	it('omits CORS allow headers for disallowed origins while keeping Vary: Origin', async () => {
		const handler = createApiHandler(() => NextResponse.json({ ok: true }), {
			allowedMethods: ['GET', 'POST'],
			cors: {
				origin: ['https://allowed.example'],
				allowedHeaders: ['Content-Type'],
				credentials: true,
			},
		});

		const preflight = await handler(
			makeNextRequest('OPTIONS', { origin: 'https://evil.example' }),
			{},
		);
		expect(preflight.status).toBe(204);
		expect(preflight.headers.get('Vary')).toBe('Origin');
		expect(preflight.headers.get('Access-Control-Allow-Origin')).toBeNull();
		expect(
			preflight.headers.get('Access-Control-Allow-Credentials'),
		).toBeNull();
		expect(preflight.headers.get('Access-Control-Allow-Methods')).toBeNull();
		expect(preflight.headers.get('Access-Control-Allow-Headers')).toBeNull();

		const getRes = await handler(
			makeNextRequest('GET', { origin: 'https://evil.example' }),
			{},
		);
		expect(getRes.headers.get('Vary')).toBe('Origin');
		expect(getRes.headers.get('Access-Control-Allow-Origin')).toBeNull();
		expect(getRes.headers.get('Access-Control-Allow-Credentials')).toBeNull();
	});

	it('never combines credentials with wildcard or missing Origin', async () => {
		const wildcardHandler = createApiHandler(
			() => NextResponse.json({ ok: true }),
			{
				allowedMethods: ['GET'],
				cors: { origin: '*', credentials: true },
			},
		);

		const wildcardRes = await wildcardHandler(
			makeNextRequest('GET', { origin: 'https://app.example' }),
			{},
		);
		expect(wildcardRes.headers.get('Access-Control-Allow-Origin')).toBe('*');
		expect(
			wildcardRes.headers.get('Access-Control-Allow-Credentials'),
		).toBeNull();

		const reflectHandler = createApiHandler(
			() => NextResponse.json({ ok: true }),
			{
				allowedMethods: ['GET', 'POST'],
				cors: {
					origin: true,
					allowedHeaders: ['Content-Type'],
					credentials: true,
				},
			},
		);

		const missingOriginRes = await reflectHandler(
			makeNextRequest('OPTIONS'),
			{},
		);
		expect(missingOriginRes.status).toBe(204);
		expect(missingOriginRes.headers.get('Vary')).toBe('Origin');
		expect(
			missingOriginRes.headers.get('Access-Control-Allow-Origin'),
		).toBeNull();
		expect(
			missingOriginRes.headers.get('Access-Control-Allow-Credentials'),
		).toBeNull();
		expect(
			missingOriginRes.headers.get('Access-Control-Allow-Methods'),
		).toBeNull();
		expect(
			missingOriginRes.headers.get('Access-Control-Allow-Headers'),
		).toBeNull();

		const reflectedRes = await reflectHandler(
			makeNextRequest('GET', { origin: 'https://app.example' }),
			{},
		);
		expect(reflectedRes.headers.get('Vary')).toBe('Origin');
		expect(reflectedRes.headers.get('Access-Control-Allow-Origin')).toBe(
			'https://app.example',
		);
		expect(reflectedRes.headers.get('Access-Control-Allow-Credentials')).toBe(
			'true',
		);
	});

	it('sets preflight methods and headers for non-credentialed allowed origins', async () => {
		const handler = createApiHandler(() => NextResponse.json({ ok: true }), {
			allowedMethods: ['GET', 'POST'],
			cors: {
				origin: ['https://allowed.example'],
				allowedHeaders: ['Content-Type'],
			},
		});

		const preflight = await handler(
			makeNextRequest('OPTIONS', { origin: 'https://allowed.example' }),
			{},
		);
		expect(preflight.status).toBe(204);
		expect(preflight.headers.get('Vary')).toBe('Origin');
		expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(
			'https://allowed.example',
		);
		expect(
			preflight.headers.get('Access-Control-Allow-Credentials'),
		).toBeNull();
		expect(preflight.headers.get('Access-Control-Allow-Methods')).toBe(
			'GET, POST',
		);
		expect(preflight.headers.get('Access-Control-Allow-Headers')).toBe(
			'Content-Type',
		);
	});
});
