import { AsyncLocalStorage } from 'node:async_hooks';

////////////////////////////////////////////////////////////////////////////////

export type LogContext = Record<string, unknown>;
export type LogMessage = string | LogContext;
export type LogSeverity = 'INFO' | 'WARNING' | 'ERROR';

////////////////////////////////////////////////////////////////////////////////

/**
 * Convert Error instances to plain objects when stringifying log entries.
 */
function serializeError(_key: string, value: unknown) {
	if (value instanceof Error) {
		return { name: value.name, message: value.message, stack: value.stack };
	}
	return value;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Create a structured Google Cloud Logging logger backed by AsyncLocalStorage
 * for propagating context across async boundaries.
 */
export function createLogger() {
	const store = new AsyncLocalStorage<LogContext>();

	/**
	 * Emit a JSON log line combining stored, per-call, and message fields.
	 */
	function write(
		severity: LogSeverity,
		message: LogMessage,
		context?: LogContext,
	) {
		const body = typeof message === 'string' ? { message } : message;
		console.log(
			JSON.stringify(
				{ ...store.getStore(), ...context, severity, ...body },
				serializeError,
			),
		);
	}

	return {
		/**
		 * Merge fields into the active context for subsequent log entries.
		 */
		addContext(context: LogContext) {
			store.enterWith({ ...store.getStore(), ...context });
		},
		/**
		 * Run a callback inside an isolated logging context.
		 */
		withContext<T>(context: LogContext, callback: () => T): T {
			return store.run(context, callback);
		},
		/**
		 * Emit a structured log entry at INFO severity.
		 */
		info: (message: LogMessage, context?: LogContext) =>
			write('INFO', message, context),
		/**
		 * Emit a structured log entry at WARNING severity.
		 */
		warn: (message: LogMessage, context?: LogContext) =>
			write('WARNING', message, context),
		/**
		 * Emit a structured log entry at ERROR severity.
		 */
		error: (message: LogMessage, context?: LogContext) =>
			write('ERROR', message, context),
	};
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Shared structured logger instance used across the job.
 */
export const logger = createLogger();
