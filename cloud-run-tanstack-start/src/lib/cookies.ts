import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie as getServerCookie } from "@tanstack/react-start/server";

////////////////////////////////////////////////////////////////////////////////

export const csrfCookieName = "__app_csrf";

// Mutations must reflect the CSRF cookie value in this header so the server can
// verify the request came through our application code, not just with cookies.
export const csrfHeaderName = "x-app-csrf";
export const sessionCookieName = "__app_session";
export const localeCookieName = "__app_locale";
export const themeCookieName = "__app_theme";

////////////////////////////////////////////////////////////////////////////////

export type CookieOptions = {
	path?: string;
	maxAge?: number;
	httpOnly?: boolean;
	sameSite?: "Lax" | "Strict" | "None";
	secure?: boolean;
};

/**
 * Extracts and URI-decodes a named cookie value from a raw `Cookie` header or
 * `document.cookie` string, returning null when absent or malformed.
 */
export function readCookie(cookieString: string | null, name: string) {
	if (!cookieString) return null;

	for (const cookie of cookieString.split(";")) {
		const trimmed = cookie.trim();
		const separatorIndex = trimmed.indexOf("=");
		if (separatorIndex === -1) continue;

		if (trimmed.slice(0, separatorIndex) !== name) continue;

		try {
			return decodeURIComponent(trimmed.slice(separatorIndex + 1));
		} catch {
			return null;
		}
	}

	return null;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Formats a cookie name, URI-encoded value, and attributes into a `Set-Cookie`
 * or `document.cookie` string. Defaults to `Path=/` and `SameSite=Lax`.
 */
export function serializeCookie(
	name: string,
	value: string,
	options: CookieOptions = {},
) {
	const { path = "/", maxAge, httpOnly, sameSite = "Lax", secure } = options;
	const parts = [`${name}=${encodeURIComponent(value)}`];
	if (path) parts.push(`Path=${path}`);
	if (maxAge !== undefined) parts.push(`Max-Age=${maxAge}`);
	if (httpOnly) parts.push("HttpOnly");
	if (sameSite) parts.push(`SameSite=${sameSite}`);
	if (secure) parts.push("Secure");
	return parts.join("; ");
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Reads a named cookie from the active server request or `document.cookie` in
 * the browser, returning null when absent or malformed.
 */
export const getCookie = createIsomorphicFn()
	.server((name: string) => getServerCookie(name) ?? null)
	.client((name: string) => readCookie(document.cookie, name));
