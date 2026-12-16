import { type NextRequest, NextResponse } from 'next/server';
import { withTraceContext } from '@/lib/logger';

////////////////////////////////////////////////////////////////////////////////

export type HttpMethod =
	| 'GET'
	| 'HEAD'
	| 'OPTIONS'
	| 'POST'
	| 'PUT'
	| 'PATCH'
	| 'DELETE';

export interface ApiCorsOptions {
	origin?: string | string[] | boolean;
	methods?: HttpMethod[];
	allowedHeaders?: string[];
	credentials?: boolean;
}

export interface ApiHandlerOptions {
	allowedMethods?: HttpMethod[];
	cors?: ApiCorsOptions;
	csrf?: boolean;
}

export type ApiRouteHandler<TContext = unknown> = (
	request: NextRequest,
	context: TContext,
) => Promise<Response> | Response;

////////////////////////////////////////////////////////////////////////////////

const CSRF_SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CSRF_SAFE_FETCHES = new Set(['same-origin', 'none']);

/**
 * Resolves the effective request host from the `host` header. Cloud Run
 * preserves the external `Host` header, whereas `x-forwarded-host` can be
 * spoofed by clients.
 */
export function getHost(request: Pick<Request, 'headers'>): string {
	return request.headers.get('host')?.trim() || '';
}

function isCsrfAllowed(request: Pick<Request, 'method' | 'headers'>): boolean {
	if (CSRF_SAFE_METHODS.has(request.method.toUpperCase())) {
		return true;
	}

	const secFetchSite = request.headers.get('sec-fetch-site') || '';
	if (CSRF_SAFE_FETCHES.has(secFetchSite)) {
		return true;
	}
	if (secFetchSite !== '') {
		return false;
	}

	const origin = request.headers.get('origin') || '';
	if (!origin) return false;
	const host = getHost(request);
	if (!host) return false;

	try {
		const parsed = new URL(origin);
		return parsed.host === host;
	} catch {
		return false;
	}
}

function buildCorsHeaders(
	request: Pick<Request, 'headers'>,
	cors: ApiCorsOptions,
	allowedMethods?: HttpMethod[],
): Headers {
	const headers = new Headers();
	const requestOrigin = request.headers.get('origin');
	const originConfig = cors.origin ?? '*';

	let allowOrigin: string | undefined;
	if (originConfig === true) {
		allowOrigin = requestOrigin || undefined;
	} else if (typeof originConfig === 'string') {
		allowOrigin = originConfig;
	} else if (Array.isArray(originConfig)) {
		if (requestOrigin && originConfig.includes(requestOrigin)) {
			allowOrigin = requestOrigin;
		}
	}

	if (originConfig === true || Array.isArray(originConfig)) {
		headers.append('Vary', 'Origin');
	}

	if (allowOrigin) {
		headers.set('Access-Control-Allow-Origin', allowOrigin);

		if (cors.credentials && allowOrigin !== '*') {
			headers.set('Access-Control-Allow-Credentials', 'true');
		}

		const methods = cors.methods ?? allowedMethods;
		if (methods && methods.length > 0) {
			headers.set('Access-Control-Allow-Methods', methods.join(', '));
		}

		if (cors.allowedHeaders && cors.allowedHeaders.length > 0) {
			headers.set(
				'Access-Control-Allow-Headers',
				cors.allowedHeaders.join(', '),
			);
		}
	}

	return headers;
}

function applyHeaders(response: Response, extraHeaders: Headers): Response {
	const nextHeaders = new Headers(response.headers);
	for (const [key, value] of extraHeaders.entries()) {
		if (key.toLowerCase() === 'vary') {
			nextHeaders.append(key, value);
		} else {
			nextHeaders.set(key, value);
		}
	}

	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers: nextHeaders,
	});
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Wraps a Next.js App Router Route Handler with HTTP method enforcement
 * (`405` + `Allow` header), optional CORS headers/preflight handling, and
 * CSRF verification (`Sec-Fetch-Site` + `Origin`/`Host`).
 */
export function createApiHandler<TContext = unknown>(
	handler: ApiRouteHandler<TContext>,
	options: ApiHandlerOptions = {},
): ApiRouteHandler<TContext> {
	const { allowedMethods, cors, csrf = true } = options;

	return async (request: NextRequest, context: TContext) =>
		withTraceContext(request.headers, async () => {
			const method = request.method.toUpperCase() as HttpMethod;

			if (allowedMethods && allowedMethods.length > 0) {
				const effectiveMethods =
					cors && !allowedMethods.includes('OPTIONS')
						? ([...allowedMethods, 'OPTIONS'] as HttpMethod[])
						: allowedMethods;

				if (!effectiveMethods.includes(method)) {
					return NextResponse.json(
						{ success: false, message: 'Method Not Allowed' },
						{
							status: 405,
							headers: { Allow: effectiveMethods.join(', ') },
						},
					);
				}
			}

			const corsHeaders = cors
				? buildCorsHeaders(request, cors, allowedMethods)
				: undefined;

			if (method === 'OPTIONS' && corsHeaders) {
				return new NextResponse(null, { status: 204, headers: corsHeaders });
			}

			if (csrf && !isCsrfAllowed(request)) {
				const res = NextResponse.json(
					{ success: false, message: 'CSRF check failed' },
					{ status: 403 },
				);
				return corsHeaders ? applyHeaders(res, corsHeaders) : res;
			}

			const response = await handler(request, context);
			return corsHeaders ? applyHeaders(response, corsHeaders) : response;
		});
}
