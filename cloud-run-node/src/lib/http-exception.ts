import type { StatusCode } from 'hono/utils/http-status';

interface HTTPExceptionOptions {
	res?: Response;
	message?: string;
	code?: string;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Error type thrown by route handlers to produce structured HTTP responses.
 */
export class HTTPException extends Error {
	readonly code?: string;
	readonly res?: Response;
	readonly status: StatusCode;

	/**
	 * Creates an HTTP error with a status code and optional details.
	 */
	constructor(status: StatusCode = 500, options?: HTTPExceptionOptions) {
		super(options?.message);
		this.code = options?.code;
		this.res = options?.res;
		this.status = status;
	}

	/**
	 * Returns the supplied response or builds a JSON error response.
	 */
	getResponse(): Response {
		if (this.res) return this.res;
		return new Response(
			JSON.stringify({
				message: this.message || 'Internal Server Error',
				code: this.code || 'INTERNAL_SERVER_ERROR',
			}),
			{
				status: this.status,
				headers: { 'content-type': 'application/json; charset=UTF-8' },
			},
		);
	}
}
