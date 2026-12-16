import { AsyncLocalStorage } from 'node:async_hooks';

import type { MiddlewareHandler } from 'hono';

////////////////////////////////////////////////////////////////////////////////

export type LogMessage = string | Record<string, unknown>;
export type LogContext = Record<string, unknown>;

////////////////////////////////////////////////////////////////////////////////

/**
 * Creates a structured JSON logger backed by `AsyncLocalStorage` so
 * request-scoped metadata is automatically attached to every log entry.
 */
export function createLogger() {
	let storage = new AsyncLocalStorage<LogContext>();

	/**
	 * Writes a JSON log entry combining stored context, severity, and payload.
	 */
	function log(
		severity: string,
		message: LogMessage,
		context: LogContext = {},
	) {
		let metadata = { ...storage.getStore(), ...context };
		let payload = typeof message === 'string' ? { message } : message;
		console.log(JSON.stringify({ ...metadata, severity, ...payload }));
	}

	/**
	 * Merges additional fields into the current async logging context.
	 */
	function addContext(context: LogContext) {
		storage.enterWith({ ...storage.getStore(), ...context });
	}

	/**
	 * Runs a callback inside an isolated logging context.
	 */
	function withContext<T>(context: LogContext, callback: () => T) {
		return storage.run(context, callback);
	}

	return {
		addContext,
		withContext,
		/**
		 * Logs an informational entry.
		 */
		info: (message: LogMessage, context?: LogContext) =>
			log('INFO', message, context),
		/**
		 * Logs a warning entry.
		 */
		warn: (message: LogMessage, context?: LogContext) =>
			log('WARNING', message, context),
		/**
		 * Logs an error entry.
		 */
		error: (message: LogMessage, context?: LogContext) =>
			log('ERROR', message, context),
	};
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Initializes an isolated logging context for each incoming request.
 */
export function loggerMiddleware(): MiddlewareHandler {
	return async (_c, next) => {
		await logger.withContext({}, next);
	};
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Shared application logger instance.
 */
export let logger = createLogger();
