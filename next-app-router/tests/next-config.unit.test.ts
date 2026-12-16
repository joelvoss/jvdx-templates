import { afterEach, describe, expect, it, vi } from 'vitest';
import nextConfig from '../next.config';

async function getHeadersMap(env: 'development' | 'production') {
	vi.stubEnv('NODE_ENV', env);
	const rules = (await nextConfig.headers?.()) ?? [];
	return new Map(rules[0].headers.map(h => [h.key, h.value]));
}

describe('nextConfig security headers', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it('tightens CSP and applies HSTS in production', async () => {
		const headers = await getHeadersMap('production');
		const csp = headers.get('Content-Security-Policy') ?? '';

		expect(csp).toContain("default-src 'self'");
		expect(csp).toContain("script-src 'self' 'unsafe-inline'");
		expect(csp).not.toContain("'unsafe-eval'");
		expect(csp).toContain("connect-src 'self'");
		expect(csp).not.toContain('ws:');
		expect(headers.get('Strict-Transport-Security')).toBe(
			'max-age=15552000; includeSubDomains',
		);
		expect(headers.get('Referrer-Policy')).toBe('no-referrer');
		expect(headers.get('X-DNS-Prefetch-Control')).toBe('off');
		expect(headers.get('X-Frame-Options')).toBe('DENY');
		expect(headers.get('Permissions-Policy')).toBe(
			'camera=(), microphone=(), geolocation=()',
		);
		expect(headers.get('Cross-Origin-Opener-Policy')).toBe('same-origin');
		expect(headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
	});

	it('allows dev script/connect directives and omits HSTS outside production', async () => {
		const headers = await getHeadersMap('development');
		const csp = headers.get('Content-Security-Policy') ?? '';

		expect(csp).toContain("'unsafe-eval'");
		expect(csp).toContain("connect-src 'self' ws: wss:");
		expect(headers.has('Strict-Transport-Security')).toBe(false);
	});
});
