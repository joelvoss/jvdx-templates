import type { NextConfig } from 'next';

function buildSecurityHeaders(
	isProduction = process.env.NODE_ENV === 'production',
) {
	const scriptSrc = isProduction
		? "'self' 'unsafe-inline'"
		: "'self' 'unsafe-eval' 'unsafe-inline'";
	const connectSrc = isProduction ? "'self'" : "'self' ws: wss:";

	// https://securityheaders.com
	const contentSecurityPolicy = [
		"default-src 'self'",
		"base-uri 'self'",
		"object-src 'none'",
		"form-action 'self'",
		"frame-ancestors 'none'",
		"child-src 'self'",
		`script-src ${scriptSrc}`,
		"style-src 'self' 'unsafe-inline'",
		'img-src * blob: data:',
		"media-src 'none'",
		`connect-src ${connectSrc}`,
		"font-src 'self'",
	].join('; ');

	const headers = [
		// https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP
		{
			key: 'Content-Security-Policy',
			value: contentSecurityPolicy,
		},
		// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Cross-Origin-Opener-Policy
		{
			key: 'Cross-Origin-Opener-Policy',
			value: 'same-origin',
		},
		// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Cross-Origin-Resource-Policy
		{
			key: 'Cross-Origin-Resource-Policy',
			value: 'same-origin',
		},
		// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Origin-Agent-Cluster
		{
			key: 'Origin-Agent-Cluster',
			value: '?1',
		},
		// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Permissions-Policy
		{
			key: 'Permissions-Policy',
			value: 'camera=(), microphone=(), geolocation=()',
		},
		// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Referrer-Policy
		{
			key: 'Referrer-Policy',
			value: 'no-referrer',
		},
		// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-Content-Type-Options
		{
			key: 'X-Content-Type-Options',
			value: 'nosniff',
		},
		// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-DNS-Prefetch-Control
		{
			key: 'X-DNS-Prefetch-Control',
			value: 'off',
		},
		// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-Download-Options
		{
			key: 'X-Download-Options',
			value: 'noopen',
		},
		// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-Frame-Options
		{
			key: 'X-Frame-Options',
			value: 'DENY',
		},
		// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-Permitted-Cross-Domain-Policies
		{
			key: 'X-Permitted-Cross-Domain-Policies',
			value: 'none',
		},
		// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-XSS-Protection
		{
			key: 'X-XSS-Protection',
			value: '0',
		},
	];

	if (isProduction) {
		// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Strict-Transport-Security
		headers.push({
			key: 'Strict-Transport-Security',
			value: 'max-age=15552000; includeSubDomains',
		});
	}

	return headers;
}

////////////////////////////////////////////////////////////////////////////////

const nextConfig: NextConfig = {
	distDir: 'dist',
	cleanDistDir: true,
	output: 'standalone',
	reactStrictMode: true,
	poweredByHeader: false,
	async headers() {
		return [
			{
				source: '/(.*)',
				headers: buildSecurityHeaders(),
			},
		];
	},
};

export default nextConfig;
