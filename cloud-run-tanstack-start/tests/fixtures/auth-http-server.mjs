// Spawned directly by `node` in `auth-http.integration.test.ts`; written as
// `.mjs` so Node runs it as an ES module without a build step.
import path from "node:path";

import express from "express";
import { toNodeHandler } from "srvx/node";
import { createServer } from "vite";

const ROOT_DIR = path.resolve(import.meta.dirname, "../..");

const vite = await createServer({
	root: ROOT_DIR,
	server: { middlewareMode: true, ws: false },
});

let server;
try {
	const { default: serverEntry } = await vite.ssrLoadModule(
		path.resolve(ROOT_DIR, "src/server.ts"),
	);
	const fixtures = await vite.ssrLoadModule(
		path.resolve(ROOT_DIR, "tests/fixtures/auth-server-functions.ts"),
	);
	const recorder = await vite.ssrLoadModule(
		path.resolve(ROOT_DIR, "tests/fixtures/auth-execution-state.ts"),
	);

	const app = express();
	app.use(toNodeHandler(serverEntry.fetch));
	process.on("message", ({ id, action }) => {
		if (action === "reset") recorder.reset();
		process.send({ id, state: recorder.snapshot() });
	});

	server = app.listen(0, "127.0.0.1", () => {
		const address = server.address();
		process.send({
			type: "ready",
			baseURL: `http://127.0.0.1:${address.port}`,
			readURL: fixtures.readFixture.url,
			mutationURL: fixtures.mutationFixture.url,
		});
	});
} catch (error) {
	await vite.close();
	throw error;
}

let shuttingDown = false;
/**
 * Closes the HTTP and Vite servers cleanly when the parent disconnects.
 */
async function shutdown() {
	if (shuttingDown) return;
	shuttingDown = true;
	const timeout = setTimeout(() => process.exit(1), 5000);
	timeout.unref();
	await new Promise((resolve) => server.close(resolve));
	await vite.close();
	process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
process.on("disconnect", shutdown);
