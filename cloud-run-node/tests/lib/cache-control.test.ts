import { Hono } from 'hono';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { cacheControl } from '~/lib/cache-control';

/**
 * Sends a GET request through `cacheControl` and returns the header value.
 */
async function getCacheHeader(options?: Parameters<typeof cacheControl>[0]) {
	let app = new Hono();
	app.get('/cacheControl/*', cacheControl(options), () => new Response('test'));
	let res = await app.request('/cacheControl/a');
	return res.headers.get('Cache-Control');
}

describe('cacheControl', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	test('no-cache when options is false', async () => {
		expect(await getCacheHeader(false)).toBe(
			'no-cache, no-store, must-revalidate',
		);
	});

	test('default cache when options is true', async () => {
		expect(await getCacheHeader(true)).toBe(
			'public, max-age=300, s-maxage=600, stale-while-revalidate',
		);
	});

	test('no-cache when NODE_ENV is development', async () => {
		vi.stubEnv('NODE_ENV', 'development');
		expect(await getCacheHeader({ maxAge: 100, sMaxAge: 200 })).toBe(
			'no-cache, no-store, must-revalidate',
		);
	});

	test('with max-age and s-maxage', async () => {
		expect(await getCacheHeader({ maxAge: 100, sMaxAge: 200 })).toBe(
			'public, max-age=100, s-maxage=200, stale-while-revalidate',
		);
	});

	test('with default max-age and s-maxage', async () => {
		expect(await getCacheHeader()).toBe(
			'public, max-age=300, s-maxage=600, stale-while-revalidate',
		);
	});
});
