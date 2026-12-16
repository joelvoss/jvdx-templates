import { fileURLToPath } from 'node:url';

import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { cors } from 'hono/cors';
import { etag, RETAINED_304_HEADERS } from 'hono/etag';
import { secureHeaders } from 'hono/secure-headers';

import { HTTPException } from '~/lib/http-exception';
import { logger, loggerMiddleware } from '~/lib/logger';
import { shutdownTracing, traceMiddleware } from '~/lib/trace';
import { books } from '~/routes/books';
import type { Variables } from '~/types';

////////////////////////////////////////////////////////////////////////////////

/**
 * Builds the Hono application with middleware, error handling, and routes.
 */
export function build() {
	let app = new Hono<{ Variables: Variables }>();

	app.use(secureHeaders());
	app.use(
		etag({
			retainedHeaders: [...RETAINED_304_HEADERS, 'access-control-allow-origin'],
		}),
	);
	app.use(cors());
	app.use(compress());
	app.use(loggerMiddleware());
	app.use(traceMiddleware());

	app.onError((err) => {
		let httpErr =
			err instanceof HTTPException
				? err
				: err.message === 'Malformed JSON in request body'
					? new HTTPException(400, {
							code: 'BAD_REQUEST',
							message: err.message,
						})
					: new HTTPException(500, {
							code: 'INTERNAL_SERVER_ERROR',
							message: err.message,
						});
		logger.error({ code: httpErr.code, message: httpErr.message });
		return httpErr.getResponse();
	});

	app.get('/', (c) => {
		logger.info('Healthcheck requested');
		return c.json({ message: 'ok' });
	});

	app.route('/v1/books', books);

	return app;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Starts the HTTP server and wires signal handlers to flush traces on exit.
 */
export async function start() {
	let hostname = '0.0.0.0';
	let port = Number(process.env.PORT || 3000);
	let app = build();

	try {
		let server = serve({ fetch: app.fetch, hostname, port });
		logger.info(`Server running at ${hostname}:${port}`);

		// Flush buffered spans on Cloud Run termination signals before exit.
		let shuttingDown = false;
		/**
		 * Stops the server and flushes pending traces before process exit.
		 */
		let onShutdownSignal = async () => {
			if (shuttingDown) return;
			shuttingDown = true;
			server.close();
			try {
				await shutdownTracing();
			} catch (err) {
				logger.error('Error flushing traces during shutdown', {
					error: err instanceof Error ? err.message : String(err),
				});
			} finally {
				process.exit(0);
			}
		};
		process.on('SIGTERM', onShutdownSignal);
		process.on('SIGINT', onShutdownSignal);
	} catch (err) {
		logger.error('Failed to start server', {
			error: err instanceof Error ? err.message : String(err),
		});
		process.exit(1);
	}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	start();
}
