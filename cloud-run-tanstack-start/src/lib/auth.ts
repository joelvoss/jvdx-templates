import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { getCookie, setCookie } from "@tanstack/react-start/server";

import {
	csrfCookieName,
	csrfHeaderName,
	sessionCookieName,
} from "~/lib/cookies";

////////////////////////////////////////////////////////////////////////////////

// NOTE(joel): Session secret must be 32+ characters for secure cookie signing.
// In production, you should set a strong secret via the SESSION_SECRET
// environment variable. The fallback is only for development and should be
// changed before deploying to production.
const SESSION_SECRET_FALLBACK = "dev-only-session-secret-change-me-1234567890";
const CSRF_BYTES = 24;
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

////////////////////////////////////////////////////////////////////////////////

/**
 * Validates that `SESSION_SECRET` is configured safely in production. No-ops
 * outside production or when `ALLOW_DEFAULT_SESSION_SECRET === "true"`.
 */
export function assertSessionSecretConfigured() {
	if (
		process.env.NODE_ENV !== "production" ||
		process.env.ALLOW_DEFAULT_SESSION_SECRET === "true"
	) {
		return;
	}

	const secret = process.env.SESSION_SECRET;
	if (!secret || secret.length < 32 || secret === SESSION_SECRET_FALLBACK) {
		throw new Error(
			"SESSION_SECRET must be set to at least 32 characters and differ from the development fallback in production",
		);
	}
}

/**
 * Returns the HMAC secret used to sign anonymous session cookies, enforcing
 * production configuration before falling back to the development secret.
 */
function getSessionPassword() {
	assertSessionSecretConfigured();
	return process.env.SESSION_SECRET || SESSION_SECRET_FALLBACK;
}

////////////////////////////////////////////////////////////////////////////////

type AnonymousSession = {
	csrfToken: string;
	expiresAt: number;
};

////////////////////////////////////////////////////////////////////////////////

/**
 * Computes a base64url HMAC-SHA256 signature for a session cookie payload.
 */
function signPayload(payload: string, secret: string) {
	return createHmac("sha256", secret).update(payload).digest("base64url");
}

/**
 * Reads, verifies, and parses the signed anonymous session cookie. Returns
 * undefined when the cookie is missing, malformed, tampered with, or expired.
 */
function readSignedSession(secret: string): AnonymousSession | undefined {
	const cookie = getCookie(sessionCookieName);
	if (!cookie) return;

	const parts = cookie.split(".");
	if (parts.length !== 2) return;
	const [payload, signature] = parts;
	if (!payload || !signature || !/^[\w-]+$/.test(payload)) return;

	if (!safeEqual(signature, signPayload(payload, secret))) return;

	try {
		const data: unknown = JSON.parse(
			Buffer.from(payload, "base64url").toString("utf8"),
		);
		if (
			typeof data === "object" &&
			data !== null &&
			"csrfToken" in data &&
			typeof data.csrfToken === "string" &&
			/^[\w-]{32}$/.test(data.csrfToken) &&
			"expiresAt" in data &&
			typeof data.expiresAt === "number" &&
			Number.isSafeInteger(data.expiresAt) &&
			data.expiresAt > Date.now()
		) {
			return { csrfToken: data.csrfToken, expiresAt: data.expiresAt };
		}
	} catch {
		return;
	}
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Ensures the request has a valid signed anonymous session and mirrors its
 * CSRF token into a readable cookie so browser code can echo it in headers.
 */
export function ensureAnonymousSession() {
	const secret = getSessionPassword();
	const baseCookieOptions = {
		secure: process.env.NODE_ENV === "production",
		sameSite: "lax" as const,
		path: "/",
	};
	let session = readSignedSession(secret);

	if (!session) {
		session = {
			csrfToken: randomBytes(CSRF_BYTES).toString("base64url"),
			expiresAt: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
		};
		const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
		setCookie(sessionCookieName, `${payload}.${signPayload(payload, secret)}`, {
			...baseCookieOptions,
			httpOnly: true,
			maxAge: SESSION_MAX_AGE_SECONDS,
		});
	}

	setCookie(csrfCookieName, session.csrfToken, {
		...baseCookieOptions,
		httpOnly: false,
		maxAge: Math.ceil((session.expiresAt - Date.now()) / 1000),
	});

	return session;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Validates a mutation request's origin, fetch metadata, and CSRF header
 * against the active session token. Returns a violation message or null.
 */
export function validateMutationRequest(request: Request, csrfToken?: string) {
	if (!csrfToken) return "Missing session";

	if (!isAllowedOrigin(request)) return "Invalid origin";

	const csrfHeader = request.headers.get(csrfHeaderName);
	if (!csrfHeader) return "Missing CSRF token";

	if (!safeEqual(csrfHeader, csrfToken)) return "Invalid CSRF token";

	return null;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Verifies that `Origin` matches the request URL origin and that
 * `Sec-Fetch-Site`, when present, indicates a same-origin request.
 */
function isAllowedOrigin(request: Request) {
	const url = new URL(request.url);
	const origin = request.headers.get("origin");
	if (!origin) return false;

	try {
		if (new URL(origin).origin !== url.origin) return false;
	} catch {
		return false;
	}

	const fetchSite = request.headers.get("sec-fetch-site");
	return fetchSite == null || fetchSite === "same-origin";
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Compares two strings in constant time so CSRF tokens and signatures can be
 * checked without leaking timing information.
 */
function safeEqual(left: string, right: string) {
	const leftBuffer = Buffer.from(left);
	const rightBuffer = Buffer.from(right);
	if (leftBuffer.length !== rightBuffer.length) return false;
	return timingSafeEqual(leftBuffer, rightBuffer);
}
