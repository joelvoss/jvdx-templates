import { AsyncLocalStorage } from "node:async_hooks";

import type { NextFunction, Request, Response } from "express";

////////////////////////////////////////////////////////////////////////////////

export type LogMessage = string | Record<string, unknown>;
export type LogSeverity = "INFO" | "WARNING" | "ERROR";

export interface LogContext {
	[key: string]: unknown;
}

////////////////////////////////////////////////////////////////////////////////

const TRACE_PARENT_RE =
	/^(?!ff)[0-9a-f]{2}-(?!0{32})([0-9a-f]{32})-(?!0{16})([0-9a-f]{16})-([0-9a-f]{2})$/;
const X_CLOUD_TRACE_RE =
	/^(?!0{32})([0-9a-f]{32})(?:\/([1-9][0-9]{0,19}))?(?:;o=([01]))?$/i;

/**
 * Returns the configured Google Cloud project ID from standard env vars.
 */
function getProjectId() {
	return (
		process.env.GOOGLE_CLOUD_PROJECT ||
		process.env.PROJECT ||
		process.env.GCLOUD_PROJECT
	);
}

/**
 * Reads a header case-insensitively from Fetch `Headers` or a Node record.
 */
function readHeader(
	headers: Headers | Record<string, string | string[] | undefined>,
	name: string,
): string | undefined {
	if (typeof (headers as Headers).get === "function") {
		return (headers as Headers).get(name) ?? undefined;
	}
	const record = headers as Record<string, string | string[] | undefined>;
	const value =
		record[name] ??
		Object.entries(record).find(
			([key]) => key.toLowerCase() === name.toLowerCase(),
		)?.[1];
	return Array.isArray(value) ? value[0] : value;
}

/**
 * Parses a W3C `traceparent` header into trace, span, and sampling fields.
 */
function parseTraceParent(header: string | undefined) {
	if (!header) return null;
	const match = TRACE_PARENT_RE.exec(header);
	if (!match) return null;

	const [, traceId, spanId, flags] = match;
	return {
		traceId,
		spanId,
		traceSampled: (Number.parseInt(flags, 16) & 1) === 1,
	};
}

/**
 * Parses a legacy `X-Cloud-Trace-Context` header into Cloud Logging fields.
 */
function parseXCloudTrace(header: string | undefined) {
	if (!header) return null;
	const match = X_CLOUD_TRACE_RE.exec(header);
	if (!match) return null;

	const [, rawTraceId, spanIdDecimal, sampledFlag] = match;
	const traceId = rawTraceId.toLowerCase();
	let spanId: string | undefined;
	if (spanIdDecimal !== undefined) {
		const parsedSpan = BigInt(spanIdDecimal);
		if (parsedSpan < 2n ** 64n) {
			spanId = parsedSpan.toString(16).padStart(16, "0");
		}
	}

	return {
		traceId,
		spanId,
		traceSampled: sampledFlag === "1",
	};
}

/**
 * Extracts Google Cloud Logging trace fields from incoming request headers
 * when a GCP project ID is configured in the environment.
 */
export function extractTraceContext(
	headers: Headers | Record<string, string | string[] | undefined>,
): LogContext {
	const projectId = getProjectId();
	if (!projectId) return {};

	const parsed =
		parseTraceParent(readHeader(headers, "traceparent")) ??
		parseXCloudTrace(readHeader(headers, "x-cloud-trace-context"));
	if (!parsed) return {};

	const context: LogContext = {
		"logging.googleapis.com/trace": `projects/${projectId}/traces/${parsed.traceId}`,
		"logging.googleapis.com/trace_sampled": parsed.traceSampled,
	};
	if (parsed.spanId) {
		context["logging.googleapis.com/spanId"] = parsed.spanId;
	}
	return context;
}

////////////////////////////////////////////////////////////////////////////////

const LOGGER_ALS_KEY = Symbol.for("cloud-run-tanstack-start.logger.als");

/**
 * Returns the process-wide AsyncLocalStorage instance so bundled Express and
 * TanStack Start server entries share per-request log context.
 */
function getSharedAsyncLocalStorage(): AsyncLocalStorage<LogContext> {
	const globalStore = globalThis as typeof globalThis &
		Record<symbol, AsyncLocalStorage<LogContext> | undefined>;
	return (globalStore[LOGGER_ALS_KEY] ??= new AsyncLocalStorage<LogContext>());
}

/**
 * Converts `Error` values in a log context or structured message into plain
 * JSON-serializable objects.
 */
function serializeContext(context: LogContext) {
	return Object.fromEntries(
		Object.entries(context).map(([key, value]) => [
			key,
			value instanceof Error
				? { name: value.name, message: value.message, stack: value.stack }
				: value,
		]),
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Creates a structured Google Cloud Logging logger backed by AsyncLocalStorage
 * for per-request context propagation.
 */
export function createLogger(
	asyncLocalStorage = new AsyncLocalStorage<LogContext>(),
) {
	/**
	 * Serializes and writes a single JSON log line with the active context.
	 */
	function log(
		severity: LogSeverity,
		message: LogMessage,
		context: LogContext = {},
	) {
		const metadata = serializeContext({
			...asyncLocalStorage.getStore(),
			...context,
		});
		const msg =
			typeof message === "string" ? { message } : serializeContext(message);

		console.log(JSON.stringify({ ...metadata, severity, ...msg }));
	}

	/**
	 * Merges additional fields into the current asynchronous log context.
	 */
	function addContext(context: LogContext) {
		asyncLocalStorage.enterWith({
			...asyncLocalStorage.getStore(),
			...context,
		});
	}

	/**
	 * Executes a callback inside an isolated per-request log context.
	 */
	function withContext<T>(context: LogContext, callback: () => T) {
		return asyncLocalStorage.run(context, callback);
	}

	return {
		addContext,
		withContext,
		info: (message: LogMessage, context?: LogContext) =>
			log("INFO", message, context),
		warn: (message: LogMessage, context?: LogContext) =>
			log("WARNING", message, context),
		error: (message: LogMessage, context?: LogContext) =>
			log("ERROR", message, context),
	};
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Global structured logger instance for server-side logging, backed by a
 * process-wide AsyncLocalStorage so bundled Express and SSR modules share
 * per-request context.
 */
export const logger = createLogger(getSharedAsyncLocalStorage());

/**
 * Express middleware that initializes an isolated logger context per request
 * and attaches Google Cloud trace fields when `GOOGLE_CLOUD_PROJECT` is set.
 */
export function expressLoggerMiddleware(
	req: Request,
	_res: Response,
	next: NextFunction,
) {
	const context = extractTraceContext(req.headers);
	logger.withContext(context, () => next());
}
