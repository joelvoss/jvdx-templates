import { createMiddleware, createStart } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";

import { ensureAnonymousSession, validateMutationRequest } from "~/lib/auth";
import { csrfCookieName, csrfHeaderName, readCookie } from "~/lib/cookies";
import { i18nMiddleware } from "~/lib/i18n";
import { logger } from "~/lib/logger";

////////////////////////////////////////////////////////////////////////////////

/**
 * Redirects non-canonical locale URLs or persists the active locale cookie.
 */
export const requestI18nMiddleware = createMiddleware().server(
	async ({ next, request }) => {
		const i18n = i18nMiddleware(request);
		if (i18n.redirect) return i18n.redirect;

		if (i18n.setCookie) {
			setResponseHeader("set-cookie", i18n.setCookie);
		}

		return next();
	},
);

////////////////////////////////////////////////////////////////////////////////

/**
 * Ensures each request has a signed anonymous session and CSRF token.
 */
export const requestSessionMiddleware = createMiddleware().server(
	async ({ next }) => {
		const { csrfToken } = ensureAnonymousSession();
		return next({ context: { csrfToken } });
	},
);

////////////////////////////////////////////////////////////////////////////////

/**
 * Blocks non-GET server function requests with invalid origin or CSRF data.
 */
export const requestMutationGuard = createMiddleware()
	// NOTE: Depending on `requestSessionMiddleware` provides a typed
	// `context.csrfToken`. TanStack Start executes middleware dependency-first
	// and deduplicates shared middleware per request, so listing both in
	// `startInstance` still runs `requestSessionMiddleware` only once:
	// https://tanstack.com/start/latest/docs/framework/react/guide/middleware
	.middleware([requestSessionMiddleware])
	.server(async ({ next, request, context, handlerType }) => {
		if (handlerType !== "serverFn" || request.method === "GET") return next();

		const violation = validateMutationRequest(request, context.csrfToken);
		if (violation) {
			logger.warn("Blocked mutation request", {
				violation,
				method: request.method,
				pathname: new URL(request.url).pathname,
			});
			return new Response(violation, { status: 403 });
		}

		return next();
	});

////////////////////////////////////////////////////////////////////////////////

/**
 * Attaches the browser CSRF header to outgoing non-GET server function calls.
 */
export const functionCsrfMiddleware = createMiddleware({
	type: "function",
}).client(async ({ method, next }) => {
	if (method === "GET" || typeof document === "undefined") return next();

	const csrfToken = readCookie(document.cookie, csrfCookieName);
	return next({
		headers: csrfToken ? { [csrfHeaderName]: csrfToken } : undefined,
	});
});

////////////////////////////////////////////////////////////////////////////////

/**
 * Wires the ordered request and server-function middleware pipeline for
 * TanStack Start.
 */
export const startInstance = createStart(() => ({
	requestMiddleware: [
		requestI18nMiddleware,
		requestSessionMiddleware,
		requestMutationGuard,
	],
	functionMiddleware: [functionCsrfMiddleware],
}));
