import { AsyncLocalStorage } from "node:async_hooks";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
	createLogger,
	extractTraceContext,
	logger as sharedLogger,
	type LogContext,
} from "~/lib/logger";

describe("lib/logger", () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
	});

	it("logs info, warn, and error with Cloud Logging severities", () => {
		const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const logger = createLogger();

		logger.info("info message");
		logger.warn("warn message");
		logger.error("error message");

		expect(consoleSpy.mock.calls.map(([entry]) => JSON.parse(entry))).toEqual([
			{ severity: "INFO", message: "info message" },
			{ severity: "WARNING", message: "warn message" },
			{ severity: "ERROR", message: "error message" },
		]);
	});

	it("supports structured object messages and merged AsyncLocalStorage context", async () => {
		const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const logger = createLogger();

		await logger.withContext(
			{ requestId: "req-1", source: "middleware" },
			async () => {
				await Promise.resolve();
				logger.addContext({ userId: "anon" });
				logger.error(
					{ message: "Request failed", code: "NOT_FOUND" },
					{ source: "handler" },
				);
			},
		);

		expect(JSON.parse(consoleSpy.mock.calls[0][0])).toEqual({
			requestId: "req-1",
			userId: "anon",
			source: "handler",
			severity: "ERROR",
			message: "Request failed",
			code: "NOT_FOUND",
		});
	});

	it("isolates context between concurrent withContext calls", async () => {
		const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const logger = createLogger();

		await Promise.all([
			logger.withContext({ requestId: "first" }, async () => {
				await Promise.resolve();
				logger.info("First");
			}),
			logger.withContext({ requestId: "second" }, async () => {
				logger.info("Second");
			}),
		]);

		const entries = consoleSpy.mock.calls.map(([entry]) => JSON.parse(entry));
		expect(entries).toContainEqual({
			requestId: "first",
			severity: "INFO",
			message: "First",
		});
		expect(entries).toContainEqual({
			requestId: "second",
			severity: "INFO",
			message: "Second",
		});
		logger.info("Outside requests");
		expect(JSON.parse(consoleSpy.mock.calls[2][0])).toEqual({
			severity: "INFO",
			message: "Outside requests",
		});
	});

	it("extracts GCP trace fields from traceparent or x-cloud-trace-context when GOOGLE_CLOUD_PROJECT is set", () => {
		expect(
			extractTraceContext({
				traceparent: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01",
			}),
		).toEqual({});

		vi.stubEnv("GOOGLE_CLOUD_PROJECT", "my-project");

		expect(
			extractTraceContext({
				traceparent: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01",
			}),
		).toEqual({
			"logging.googleapis.com/trace":
				"projects/my-project/traces/0af7651916cd43dd8448eb211c80319c",
			"logging.googleapis.com/spanId": "b7ad6b7169203331",
			"logging.googleapis.com/trace_sampled": true,
		});

		expect(
			extractTraceContext({
				"x-cloud-trace-context": "105445aa7843bc8bf206b12000100000/1;o=0",
			}),
		).toEqual({
			"logging.googleapis.com/trace":
				"projects/my-project/traces/105445aa7843bc8bf206b12000100000",
			"logging.googleapis.com/spanId": "0000000000000001",
			"logging.googleapis.com/trace_sampled": false,
		});

		expect(
			extractTraceContext({
				"x-cloud-trace-context": "00000000000000000000000000000000/1;o=1",
			}),
		).toEqual({});
		expect(
			extractTraceContext({
				"X-Cloud-Trace-Context": "105445AA7843BC8BF206B12000100000/1;o=1",
			}),
		).toEqual({
			"logging.googleapis.com/trace":
				"projects/my-project/traces/105445aa7843bc8bf206b12000100000",
			"logging.googleapis.com/spanId": "0000000000000001",
			"logging.googleapis.com/trace_sampled": true,
		});
	});

	it("serializes Error instances in context and object messages", () => {
		const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const logger = createLogger();
		const error = new TypeError("boom");

		logger.error("Failed request", { error });
		logger.error({ message: "Failed object", error });

		const entries = consoleSpy.mock.calls.map(([entry]) => JSON.parse(entry));
		expect(entries).toEqual([
			{
				severity: "ERROR",
				message: "Failed request",
				error: {
					name: "TypeError",
					message: "boom",
					stack: error.stack,
				},
			},
			{
				severity: "ERROR",
				message: "Failed object",
				error: {
					name: "TypeError",
					message: "boom",
					stack: error.stack,
				},
			},
		]);
	});

	it("backs the default logger with a globalThis-shared AsyncLocalStorage while keeping createLogger isolated", () => {
		const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const sharedAls = (
			globalThis as Record<symbol, AsyncLocalStorage<LogContext> | undefined>
		)[Symbol.for("cloud-run-tanstack-start.logger.als")];

		expect(sharedAls).toBeInstanceOf(AsyncLocalStorage);

		const isolatedLogger = createLogger();
		sharedAls!.run({ trace: "shared-trace" }, () => {
			sharedLogger.info("From shared logger");
			isolatedLogger.info("From isolated logger");
		});

		const entries = consoleSpy.mock.calls.map(([entry]) => JSON.parse(entry));
		expect(entries).toEqual([
			{
				trace: "shared-trace",
				severity: "INFO",
				message: "From shared logger",
			},
			{
				severity: "INFO",
				message: "From isolated logger",
			},
		]);
	});
});
