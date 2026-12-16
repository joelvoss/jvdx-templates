import { createServer, request as httpRequest, type Server } from "node:http";

import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createExpressApp, createSecurityHeaders } from "~/express-server";
import { validateMutationRequest } from "~/lib/auth";
import { expressLoggerMiddleware, logger } from "~/lib/logger";

vi.mock("vite", () => ({
	createServer: async () => ({
		middlewares: (_req: unknown, _res: unknown, next: () => void) => next(),
		ssrLoadModule: async () => ({
			default: {
				fetch: (request: Request) =>
					Response.json({
						url: request.url,
						violation: validateMutationRequest(request, "csrf-token"),
					}),
			},
		}),
	}),
}));

let server: Server | undefined;

/**
 * Starts an Express app on an ephemeral loopback port and returns its port.
 */
async function startServer(app: express.Express) {
	server = createServer(app);
	await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
	const address = server.address();
	if (!address || typeof address === "string") {
		throw new Error("Missing server address");
	}
	return address.port;
}

/**
 * Closes the active test HTTP server if one is running.
 */
async function closeServer() {
	if (!server) return;
	const current = server;
	await new Promise<void>((resolve, reject) =>
		current.close((error) => (error ? reject(error) : resolve())),
	);
	server = undefined;
}

describe("Express srvx proxy boundary", () => {
	beforeEach(() => {
		vi.stubEnv("NODE_ENV", "development");
		vi.stubEnv("K_SERVICE", "");
	});

	afterEach(async () => {
		await closeServer();
		vi.unstubAllEnvs();
	});

	it.each([
		[
			"",
			"https://app.example",
			"http://app.example/_serverFn",
			"Invalid origin",
		],
		["", "http://app.example", "http://app.example/_serverFn", null],
		[
			"cloud-run-service",
			"https://app.example",
			"https://app.example/_serverFn",
			null,
		],
		[
			"cloud-run-service",
			"https://evil.example",
			"https://app.example/_serverFn",
			"Invalid origin",
		],
		[
			"cloud-run-service",
			"http://app.example",
			"https://app.example/_serverFn",
			"Invalid origin",
		],
	])(
		"uses service %s and rejects/accepts origin %s",
		async (service, origin, url, violation) => {
			vi.stubEnv("K_SERVICE", service);
			const port = await startServer(await createExpressApp());
			const response = await new Promise<{ status: number; data: unknown }>(
				(resolve, reject) => {
					const request = httpRequest(
						`http://127.0.0.1:${port}/_serverFn`,
						{
							method: "POST",
							headers: {
								host: "app.example",
								origin,
								"x-forwarded-proto": "http, https",
								"x-forwarded-host": "evil.example",
								"x-forwarded-for": "9.9.9.9",
								"x-app-csrf": "csrf-token",
								"sec-fetch-site": "same-origin",
							},
						},
						(response) => {
							let body = "";
							response.setEncoding("utf8");
							response.on("data", (chunk) => {
								body += chunk;
							});
							response.on("error", reject);
							response.on("end", () =>
								resolve({
									status: response.statusCode!,
									data: JSON.parse(body),
								}),
							);
						},
					);
					request.on("error", reject);
					request.end();
				},
			);
			expect(response.status).toBe(200);
			expect(response.data).toEqual({ url, violation });
		},
	);
});

describe("createSecurityHeaders", () => {
	it("includes CSP and Permissions-Policy in development and production", () => {
		const devHeaders = createSecurityHeaders(true);
		expect(devHeaders.get("Permissions-Policy")).toBe(
			"camera=(), microphone=(), geolocation=()",
		);
		expect(devHeaders.get("Content-Security-Policy")).toContain(
			"'unsafe-eval'",
		);
		expect(devHeaders.get("Content-Security-Policy")).toContain("ws:");
		expect(devHeaders.get("X-Frame-Options")).toBe("DENY");
		expect(devHeaders.has("Strict-Transport-Security")).toBe(false);

		const prodHeaders = createSecurityHeaders(false);
		const prodCsp = prodHeaders.get("Content-Security-Policy") ?? "";
		expect(prodHeaders.get("Permissions-Policy")).toBe(
			"camera=(), microphone=(), geolocation=()",
		);
		expect(prodHeaders.get("X-Frame-Options")).toBe("DENY");
		expect(prodCsp).toContain("default-src 'self'");
		expect(prodCsp).toContain("base-uri 'self'");
		expect(prodCsp).toContain("object-src 'none'");
		expect(prodCsp).toContain("form-action 'self'");
		expect(prodCsp).toContain("frame-ancestors 'none'");
		expect(prodCsp).toContain("font-src 'self'");
		expect(prodCsp).not.toContain("'unsafe-eval'");
		expect(prodCsp).not.toContain("ws:");
		expect(prodHeaders.get("Strict-Transport-Security")).toBe(
			"max-age=15552000; includeSubDomains",
		);
	});
});

describe("expressLoggerMiddleware", () => {
	afterEach(async () => {
		await closeServer();
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
	});

	it("propagates and isolates trace context across concurrent Express requests", async () => {
		vi.stubEnv("GOOGLE_CLOUD_PROJECT", "my-project");
		const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});

		const app = express();
		app.use(expressLoggerMiddleware);
		app.get("/slow", async (_req, res) => {
			await new Promise((resolve) => setTimeout(resolve, 15));
			logger.addContext({ route: "/slow" });
			logger.info("Slow Express request");
			res.send("slow");
		});
		app.get("/fast", async (_req, res) => {
			await Promise.resolve();
			logger.info("Fast Express request");
			res.send("fast");
		});

		const port = await startServer(app);

		await Promise.all([
			fetch(`http://127.0.0.1:${port}/slow`, {
				headers: {
					traceparent:
						"00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-1111111111111111-01",
				},
			}),
			fetch(`http://127.0.0.1:${port}/fast`, {
				headers: {
					traceparent:
						"00-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb-2222222222222222-00",
				},
			}),
		]);

		logger.info("Outside Express requests");

		const entries = consoleSpy.mock.calls.map(([entry]) => JSON.parse(entry));
		expect(entries).toContainEqual({
			"logging.googleapis.com/trace":
				"projects/my-project/traces/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
			"logging.googleapis.com/spanId": "1111111111111111",
			"logging.googleapis.com/trace_sampled": true,
			route: "/slow",
			severity: "INFO",
			message: "Slow Express request",
		});
		expect(entries).toContainEqual({
			"logging.googleapis.com/trace":
				"projects/my-project/traces/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
			"logging.googleapis.com/spanId": "2222222222222222",
			"logging.googleapis.com/trace_sampled": false,
			severity: "INFO",
			message: "Fast Express request",
		});
		expect(entries).toContainEqual({
			severity: "INFO",
			message: "Outside Express requests",
		});
	});
});
