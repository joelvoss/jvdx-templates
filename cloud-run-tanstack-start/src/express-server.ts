import type { AddressInfo } from "node:net";

import express from "express";
import type {
	NextFunction,
	Request as ExpressRequest,
	Response as ExpressResponse,
} from "express";
import type { NodeHttp1Handler } from "srvx";
import { toNodeHandler } from "srvx/node";
import type { ViteDevServer } from "vite";

import { assertSessionSecretConfigured } from "~/lib/auth";
import { expressLoggerMiddleware, logger } from "~/lib/logger";

////////////////////////////////////////////////////////////////////////////////

type ServerEntry = {
	fetch: (request: Request) => Promise<Response>;
};

export type CreateExpressAppOptions = {
	development?: boolean;
	cloudRun?: boolean;
	viteServer?: ViteDevServer;
};

////////////////////////////////////////////////////////////////////////////////

/**
 * Builds the default HTTP security headers map, adding HSTS outside
 * development and allowing Vite HMR script/WebSocket directives in dev mode.
 */
export function createSecurityHeaders(
	development = process.env.NODE_ENV === "development",
) {
	const scriptSrc = development
		? "'self' 'unsafe-inline' 'unsafe-eval'"
		: "'self' 'unsafe-inline'";
	const connectSrc = development ? "'self' ws: wss:" : "'self'";
	const contentSecurityPolicy = [
		"default-src 'self'",
		"base-uri 'self'",
		"object-src 'none'",
		"form-action 'self'",
		"frame-ancestors 'none'",
		`script-src ${scriptSrc}`,
		"style-src 'self' 'unsafe-inline'",
		"img-src * blob: data:",
		"media-src 'none'",
		`connect-src ${connectSrc}`,
		"font-src 'self'",
	].join("; ");

	const headers = new Map([
		["Content-Security-Policy", contentSecurityPolicy],
		["Cross-Origin-Resource-Policy", "same-origin"],
		["Cross-Origin-Opener-Policy", "same-origin"],
		["Origin-Agent-Cluster", "?1"],
		["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
		["Referrer-Policy", "no-referrer"],
		["X-Content-Type-Options", "nosniff"],
		["X-DNS-Prefetch-Control", "off"],
		["X-Download-Options", "noopen"],
		["X-Frame-Options", "DENY"],
		["X-Permitted-Cross-Domain-Policies", "none"],
		["X-XSS-Protection", "0"],
	]);
	if (!development) {
		headers.set(
			"Strict-Transport-Security",
			"max-age=15552000; includeSubDomains",
		);
	}
	return headers;
}

/**
 * Creates the Express application wired with security headers, Cloud Run
 * proxy normalization, and either Vite dev middleware or production assets.
 */
export async function createExpressApp(options: CreateExpressAppOptions = {}) {
	const development =
		options.development ?? process.env.NODE_ENV === "development";
	const cloudRun = options.cloudRun ?? Boolean(process.env.K_SERVICE);
	const nodeAdapterOptions = { trustProxy: cloudRun };
	const securityHeaders = createSecurityHeaders(development);

	const app = express();
	app.use(expressLoggerMiddleware);
	app.use((_req, res, next) => {
		res.setHeaders(securityHeaders);
		res.removeHeader("X-Powered-By");
		next();
	});

	if (cloudRun) {
		app.use((req, _res, next) => {
			// Cloud Run terminates HTTPS before the container. Preserve Host rather
			// than trusting client-supplied forwarded host/IP headers.
			delete req.headers["x-forwarded-host"];
			delete req.headers["x-forwarded-for"];
			req.headers["x-forwarded-proto"] = "https";
			next();
		});
	}

	if (development) {
		// In development, Vite's middleware serves client assets and handles SSR.
		const viteDevServer =
			options.viteServer ??
			(await (
				await import("vite")
			).createServer({
				server: { middlewareMode: true },
			}));
		app.use(viteDevServer.middlewares);
		app.use(async (req, res, next) => {
			try {
				const { default: serverEntry } = (await viteDevServer.ssrLoadModule(
					"./src/server.ts",
				)) as { default: ServerEntry };
				const handler = toNodeHandler(
					serverEntry.fetch,
					nodeAdapterOptions,
				) as NodeHttp1Handler;
				await handler(req, res);
			} catch (error) {
				if (error instanceof Error) {
					viteDevServer.ssrFixStacktrace(error);
				}
				next(error);
			}
		});
	} else {
		// @ts-expect-error Built server bundle exists in dist/ after `vite build`.
		const { default: handler } = (await import("./server/server.js")) as {
			default: ServerEntry;
		};
		const nodeHandler = toNodeHandler(
			handler.fetch,
			nodeAdapterOptions,
		) as NodeHttp1Handler;
		app.use(
			express.static("client", {
				maxAge: "1y",
				immutable: true,
			}),
		);
		app.use(async (req, res) => {
			await nodeHandler(req, res);
		});
	}

	// Browser navigations, HMR reloads, and closed connections can abort an SSR
	// stream after rendering starts. Treat those disconnects as normal lifecycle
	// events, and pass unrelated errors to Express.
	app.use(
		(
			error: unknown,
			req: ExpressRequest,
			res: ExpressResponse,
			next: NextFunction,
		) => {
			const code =
				typeof error === "object" && error !== null && "code" in error
					? error.code
					: undefined;
			const message = error instanceof Error ? error.message : String(error);
			const clientAborted =
				code === "ECONNRESET" ||
				code === "ABORT_ERR" ||
				message === "aborted" ||
				(req.destroyed && res.destroyed);

			if (clientAborted) return;
			logger.error("Unhandled request error", {
				error: message,
				method: req.method,
				path: req.originalUrl,
			});
			next(error);
		},
	);

	return app;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Validates runtime configuration, starts the HTTP server on `PORT`, and
 * installs graceful `SIGINT`/`SIGTERM` shutdown handlers.
 */
export async function startServer(options: CreateExpressAppOptions = {}) {
	try {
		assertSessionSecretConfigured();
	} catch (error) {
		logger.error(
			error instanceof Error ? error.message : "Invalid runtime configuration",
		);
		process.exit(1);
	}

	const port = Number.parseInt(process.env.PORT || "3000", 10);
	const app = await createExpressApp(options);
	const server = app.listen(port, () => {
		const address = server.address() as AddressInfo | null;
		const listeningPort = address?.port ?? port;
		logger.info(`Server is running on http://localhost:${listeningPort}`, {
			port: listeningPort,
		});
	});

	let shuttingDown = false;

	/**
	 * Closes the Vite dev server (when present) and exits once HTTP connections
	 * have drained.
	 */
	const finishShutdown = async (
		timeout: ReturnType<typeof setTimeout>,
		serverError?: Error,
	) => {
		let closeError: unknown;
		try {
			await options.viteServer?.close();
		} catch (error) {
			closeError = error;
		}
		clearTimeout(timeout);
		const shutdownError = serverError ?? closeError;
		if (shutdownError) {
			logger.error("Error during shutdown", {
				error:
					shutdownError instanceof Error
						? shutdownError.message
						: String(shutdownError),
			});
			process.exit(1);
		}
		process.exit(0);
	};

	/**
	 * Drains active connections and exits cleanly on termination signals.
	 */
	const shutdown = (signal: NodeJS.Signals) => {
		if (shuttingDown) return;
		shuttingDown = true;
		logger.info(`Received ${signal}. Shutting down...`, { signal });
		const timeout = setTimeout(() => process.exit(1), 10_000);
		timeout.unref();
		server.close((error) => {
			void finishShutdown(timeout, error);
		});
	};

	process.on("SIGINT", () => shutdown("SIGINT"));
	process.on("SIGTERM", () => shutdown("SIGTERM"));

	return server;
}

/**
 * Start the HTTP server only when executed as the entrypoint (Node 26+
 * native `import.meta.main`), so tests and fixtures can import
 * `createExpressApp` without binding a port or installing signal handlers.
 */
if (import.meta.main) {
	await startServer();
}
