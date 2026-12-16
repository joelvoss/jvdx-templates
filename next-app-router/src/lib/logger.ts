export type LogMessage = string | Record<string, unknown>;
export type LogSeverity = 'INFO' | 'WARNING' | 'ERROR';

export interface LogContext {
	[key: string]: unknown;
}

interface ContextStore<T> {
	getStore(): T | undefined;
	enterWith(store: T): void;
	run<R>(store: T, callback: () => R): R;
}

////////////////////////////////////////////////////////////////////////////////

const TRACE_PARENT_RE =
	/^(?!ff)[0-9a-f]{2}-(?!0{32})([0-9a-f]{32})-(?!0{16})([0-9a-f]{16})-([0-9a-f]{2})$/;
const X_CLOUD_TRACE_RE =
	/^(?!0{32})([0-9a-f]{32})(?:\/([1-9][0-9]{0,19}))?(?:;o=([01]))?$/i;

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

function getProjectId() {
	if (typeof process === 'undefined') return undefined;
	return (
		process.env.GOOGLE_CLOUD_PROJECT ||
		process.env.PROJECT ||
		process.env.GCLOUD_PROJECT
	);
}

function readHeader(
	headers: Headers | Record<string, string | string[] | undefined>,
	name: string,
): string | undefined {
	if (typeof (headers as Headers).get === 'function') {
		return (headers as Headers).get(name) ?? undefined;
	}
	const record = headers as Record<string, string | string[] | undefined>;
	const direct = record[name];
	const value =
		direct ??
		Object.entries(record).find(
			([key]) => key.toLowerCase() === name.toLowerCase(),
		)?.[1];
	return Array.isArray(value) ? value[0] : value;
}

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

const MAX_SPAN_ID = BigInt('18446744073709551616');

function parseXCloudTrace(header: string | undefined) {
	if (!header) return null;
	const match = X_CLOUD_TRACE_RE.exec(header);
	if (!match) return null;

	const [, traceId, spanIdDecimal, sampledFlag] = match;
	let spanId: string | undefined;
	if (spanIdDecimal !== undefined) {
		const parsedSpan = BigInt(spanIdDecimal);
		if (parsedSpan < MAX_SPAN_ID) {
			spanId = parsedSpan.toString(16).padStart(16, '0');
		}
	}

	return {
		traceId: traceId.toLowerCase(),
		spanId,
		traceSampled: sampledFlag === '1',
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

	const traceparent = readHeader(headers, 'traceparent');
	const xCloudTrace = readHeader(headers, 'x-cloud-trace-context');

	const parsed = parseTraceParent(traceparent) ?? parseXCloudTrace(xCloudTrace);
	if (!parsed) return {};

	const context: LogContext = {
		'logging.googleapis.com/trace': `projects/${projectId}/traces/${parsed.traceId}`,
		'logging.googleapis.com/trace_sampled': parsed.traceSampled,
	};
	if (parsed.spanId) {
		context['logging.googleapis.com/spanId'] = parsed.spanId;
	}
	return context;
}

////////////////////////////////////////////////////////////////////////////////

function createContextStore(): ContextStore<LogContext> {
	if (
		typeof process !== 'undefined' &&
		typeof process.getBuiltinModule === 'function'
	) {
		const asyncHooks = process.getBuiltinModule('node:async_hooks') as
			| typeof import('node:async_hooks')
			| undefined;
		if (asyncHooks?.AsyncLocalStorage) {
			return new asyncHooks.AsyncLocalStorage<LogContext>();
		}
	}

	return {
		getStore: () => undefined,
		enterWith: () => {},
		run: (_store, callback) => callback(),
	};
}

/**
 * Creates a structured Google Cloud Logging logger backed by AsyncLocalStorage
 * on Node.js for per-request context propagation.
 */
export function createLogger() {
	const contextStore = createContextStore();

	function write(
		severity: LogSeverity,
		message: LogMessage,
		context: LogContext = {},
	) {
		const metadata = serializeContext({
			...contextStore.getStore(),
			...context,
		});
		const msg =
			typeof message === 'string' ? { message } : serializeContext(message);

		console.log(JSON.stringify({ ...metadata, severity, ...msg }));
	}

	function addContext(context: LogContext) {
		contextStore.enterWith({
			...contextStore.getStore(),
			...context,
		});
	}

	function withContext<T>(context: LogContext, callback: () => T): T {
		return contextStore.run(context, callback);
	}

	return {
		addContext,
		withContext,
		info: (message: LogMessage, context?: LogContext) =>
			write('INFO', message, context),
		warn: (message: LogMessage, context?: LogContext) =>
			write('WARNING', message, context),
		error: (message: LogMessage, context?: LogContext) =>
			write('ERROR', message, context),
	};
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Structured logger that emits Google Cloud Logging JSON (`INFO`, `WARNING`,
 * `ERROR`) with optional context objects and per-request trace correlation.
 */
export const log = createLogger();

/**
 * Runs `callback` with Google Cloud trace fields extracted from `headers`
 * attached to the active log context.
 */
export function withTraceContext<T>(
	headers: Headers | Record<string, string | string[] | undefined>,
	callback: () => T,
): T {
	return log.withContext(extractTraceContext(headers), callback);
}
