// NOTE: Spawned directly by `node` in `site.integration.test.ts`; written as
// `.mjs` so Node runs it as an ES module without a build step.
import path from "node:path";

import { createServer } from "vite";

const ROOT_DIR = path.resolve(import.meta.dirname, "../..");
const REAL_FIRESTORE_PATH = path.resolve(ROOT_DIR, "src/lib/firestore.ts");
const FAKE_FIRESTORE_PATH = path.resolve(
	ROOT_DIR,
	"tests/fixtures/in-memory-firestore.ts",
);

const fakeFirestorePlugin = {
	name: "test-in-memory-firestore",
	enforce: "pre",
	/**
	 * Redirects imports of `~/lib/firestore` to the in-memory test double.
	 */
	resolveId(source) {
		if (
			source === "~/lib/firestore" ||
			source === REAL_FIRESTORE_PATH ||
			source.endsWith("/src/lib/firestore") ||
			source.endsWith("/src/lib/firestore.ts")
		) {
			return FAKE_FIRESTORE_PATH;
		}
	},
};

const vite = await createServer({
	root: ROOT_DIR,
	server: { middlewareMode: true, hmr: false },
	plugins: [fakeFirestorePlugin],
});

let server;
try {
	const firestoreFixture = await vite.ssrLoadModule(FAKE_FIRESTORE_PATH);
	const { createExpressApp } = await vite.ssrLoadModule(
		path.resolve(ROOT_DIR, "src/express-server.ts"),
	);

	const app = await createExpressApp({ development: true, viteServer: vite });

	process.on(
		"message",
		({ id, action, books, operation, message, persistent }) => {
			if (action === "reset") {
				firestoreFixture.resetFirestore(books ?? []);
			} else if (action === "failNext") {
				firestoreFixture.failNextFirestoreOperation(
					operation,
					message,
					Boolean(persistent),
				);
			}
			process.send({ id, books: firestoreFixture.snapshotBooks() });
		},
	);

	server = app.listen(0, "127.0.0.1", () => {
		const address = server.address();
		process.send({
			type: "ready",
			baseURL: `http://127.0.0.1:${address.port}`,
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
