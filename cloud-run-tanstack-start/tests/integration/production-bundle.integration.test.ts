import { execFile, spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { stopChildProcess } from "../fixtures/process-helpers";

////////////////////////////////////////////////////////////////////////////////

const execFileAsync = promisify(execFile);
const DIST_DIR = path.resolve(process.cwd(), "dist");
const BUILD_TIMEOUT_MS = 60_000;

let runningProcess: ChildProcess | undefined;

/**
 * Spawns the built `dist/express-server.js` bundle and resolves with its bound
 * port once the structured INFO startup log appears.
 */
async function startProductionBundle(env: Record<string, string>) {
	const child = spawn("node", ["express-server.js"], {
		cwd: DIST_DIR,
		env: {
			...process.env,
			NODE_ENV: "production",
			PORT: "0",
			K_SERVICE: "",
			...env,
		},
		stdio: ["ignore", "pipe", "pipe"],
	});
	runningProcess = child;

	let logs = "";
	child.stdout?.on("data", (chunk) => {
		logs += String(chunk);
	});
	child.stderr?.on("data", (chunk) => {
		logs += String(chunk);
	});

	const port = await new Promise<number>((resolve, reject) => {
		const timeout = setTimeout(() => {
			reject(new Error(`Production server timed out\n${logs}`));
		}, 15_000);

		/**
		 * Scans buffered stdout lines for the JSON listening-port announcement.
		 */
		function onData() {
			for (const line of logs.split("\n")) {
				if (!line.trim()) continue;
				try {
					const parsed = JSON.parse(line) as {
						severity?: string;
						port?: number;
					};
					if (parsed.severity === "INFO" && typeof parsed.port === "number") {
						clearTimeout(timeout);
						child.stdout?.off("data", onData);
						resolve(parsed.port);
						return;
					}
				} catch {
					// Ignore non-JSON lines while scanning output.
				}
			}
		}

		child.stdout?.on("data", onData);
		child.once("error", (error) => {
			clearTimeout(timeout);
			reject(error);
		});
		child.once("exit", (code) => {
			clearTimeout(timeout);
			reject(new Error(`Production server exited early (${code})\n${logs}`));
		});
	});

	return { child, port, getLogs: () => logs };
}

////////////////////////////////////////////////////////////////////////////////

describe("production bundle smoke", () => {
	beforeAll(async () => {
		await execFileAsync("./Taskfile.sh", ["build"], {
			cwd: process.cwd(),
		});
	}, BUILD_TIMEOUT_MS);

	afterEach(async () => {
		await stopChildProcess(runningProcess);
		runningProcess = undefined;
	});

	it.each([
		["missing", ""],
		["short", "too-short"],
		["fallback", "dev-only-session-secret-change-me-1234567890"],
	])(
		"fails fast on startup in production when SESSION_SECRET is %s",
		async (_label, secret) => {
			const child = spawn("node", ["express-server.js"], {
				cwd: DIST_DIR,
				env: {
					...process.env,
					NODE_ENV: "production",
					ALLOW_DEFAULT_SESSION_SECRET: "",
					SESSION_SECRET: secret,
					PORT: "0",
				},
				stdio: ["ignore", "pipe", "pipe"],
			});

			let stdout = "";
			child.stdout?.on("data", (chunk) => {
				stdout += String(chunk);
			});

			const exitCode = await new Promise<number | null>((resolve) => {
				child.once("exit", resolve);
			});

			expect(exitCode).toBe(1);
			const logEntry = JSON.parse(stdout.trim().split("\n")[0]);
			expect(logEntry.severity).toBe("ERROR");
			expect(logEntry.message).toContain("SESSION_SECRET");
		},
	);

	it("serves /, production security headers, and static assets from dist/", async () => {
		const { port } = await startProductionBundle({
			SESSION_SECRET: "prod-smoke-test-secret-at-least-32-chars",
		});

		const response = await fetch(`http://127.0.0.1:${port}/`);
		expect(response.status).toBe(200);
		expect(response.headers.get("content-security-policy")).toContain(
			"default-src 'self'",
		);
		expect(response.headers.get("content-security-policy")).not.toContain(
			"'unsafe-eval'",
		);
		expect(response.headers.get("permissions-policy")).toBe(
			"camera=(), microphone=(), geolocation=()",
		);
		expect(response.headers.get("strict-transport-security")).toBe(
			"max-age=15552000; includeSubDomains",
		);
		expect(response.headers.get("x-frame-options")).toBe("DENY");
		expect(response.headers.get("x-powered-by")).toBeNull();

		const html = await response.text();
		expect(html).toContain("Welcome to Book Manager");

		const assetMatch = html.match(/\/assets\/[^"'\s>]+\.(?:css|js)/);
		expect(assetMatch?.[0]).toBeTruthy();

		const assetResponse = await fetch(
			`http://127.0.0.1:${port}${assetMatch![0]}`,
		);
		expect(assetResponse.status).toBe(200);
		expect(assetResponse.headers.get("cache-control")).toContain("immutable");
	});

	it("starts with ALLOW_DEFAULT_SESSION_SECRET=true for local smoke runs", async () => {
		const { port } = await startProductionBundle({
			SESSION_SECRET: "",
			ALLOW_DEFAULT_SESSION_SECRET: "true",
		});

		const response = await fetch(`http://127.0.0.1:${port}/`);
		expect(response.status).toBe(200);
	});

	it("propagates trace context from Express middleware into TanStack Start logs", async () => {
		const { child, port, getLogs } = await startProductionBundle({
			SESSION_SECRET: "prod-smoke-test-secret-at-least-32-chars",
			GOOGLE_CLOUD_PROJECT: "my-gcp-project",
		});

		const response = await fetch(`http://127.0.0.1:${port}/_serverFn/blocked`, {
			method: "POST",
			headers: {
				traceparent: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01",
			},
		});
		expect(response.status).toBe(403);

		await stopChildProcess(child);

		const logEntries = getLogs()
			.split("\n")
			.filter((line) => line.trim())
			.map((line) => JSON.parse(line) as Record<string, unknown>);

		expect(logEntries).toContainEqual(
			expect.objectContaining({
				severity: "WARNING",
				message: "Blocked mutation request",
				"logging.googleapis.com/trace":
					"projects/my-gcp-project/traces/0af7651916cd43dd8448eb211c80319c",
				"logging.googleapis.com/spanId": "b7ad6b7169203331",
				"logging.googleapis.com/trace_sampled": true,
			}),
		);
	});
});
