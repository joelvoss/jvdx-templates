import { copyFile, writeFile } from "node:fs/promises";
import { builtinModules } from "node:module";
import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { build, defineConfig, type Plugin } from "vite";

import packageJson from "./package.json" with { type: "json" };

////////////////////////////////////////////////////////////////////////////////

/**
 * Configures Vite, TanStack Start, React Compiler, Tailwind CSS, and the
 * production Express server bundle.
 */
export default defineConfig({
	resolve: {
		tsconfigPaths: true,
	},
	server: {
		port: 3000,
	},
	environments: {
		client: {
			build: {
				rollupOptions: {
					output: {
						manualChunks,
					},
				},
			},
		},
	},
	plugins: [
		tailwindcss(),
		tanstackStart({
			srcDirectory: "src",
			serverFns: {
				// CSRF is handled by `requestMutationGuard` in `src/start.ts`, which
				// validates the request origin and a session-bound CSRF token.
				disableCsrfMiddlewareWarning: true,
			},
		}),
		// React's Vite plugin must run after TanStack Start's Vite plugin.
		react({ compiler: true }),
		// Drop unused React Aria locale bundles before Vite resolves them.
		optimizeLocalesPlugin(["en-US", "de-DE"]),
		productionBundlePlugin(),
	],
});

////////////////////////////////////////////////////////////////////////////////

const REACT_ARIA_PATH_RE =
	/[/\\](@react-stately|@react-aria|@react-spectrum|react-aria-components|react-aria)[/\\]/;
const LOCALE_RE = /[a-z]{2}-[A-Z]{2}/;

/**
 * Replaces unused React Aria locale imports with an empty virtual module to
 * shrink client bundles. Unlike `@react-aria/optimize-locales-plugin`, this
 * also intercepts re-exports passing through the unscoped `react-aria` package.
 */
function optimizeLocalesPlugin(locales: string[]): Plugin {
	const included = locales.map((l) => new Intl.Locale(l));
	/**
	 * Checks whether a candidate locale matches a configured language/region.
	 */
	const matches = (a: Intl.Locale, b: Intl.Locale) =>
		a.language === b.language && (!b.region || a.region === b.region);

	return {
		name: "optimize-locales",
		enforce: "pre",
		/**
		 * Redirects unused React Aria locale files to an empty virtual module.
		 */
		resolveId(specifier, sourcePath, options) {
			if (!sourcePath || options?.ssr) return;
			if (!REACT_ARIA_PATH_RE.test(sourcePath)) return;
			const match = specifier.match(LOCALE_RE);
			if (!match) return;
			const locale = new Intl.Locale(match[0]);
			if (!included.some((l) => matches(locale, l))) {
				return "\0empty-locale";
			}
		},
		/**
		 * Serves an empty module for excluded React Aria locale imports.
		 */
		load(id) {
			if (id === "\0empty-locale") return "export default {};";
		},
	};
}

////////////////////////////////////////////////////////////////////////////////

const VENDOR_CHUNKS = [
	["vendor-react", ["/react/", "/react-dom/", "/scheduler/"]],
	[
		"vendor-aria",
		[
			"/react-aria-components/",
			"/react-aria/",
			"/@react-aria/",
			"/@react-stately/",
			"/@internationalized/",
		],
	],
] as const;

/**
 * Groups stable vendor packages into dedicated chunks so browser caches survive
 * application code deploys.
 */
function manualChunks(id: string): string | undefined {
	if (!id.includes("node_modules")) return;
	for (const [chunk, packages] of VENDOR_CHUNKS) {
		if (packages.some((pkg) => id.includes(pkg))) return chunk;
	}
}

////////////////////////////////////////////////////////////////////////////////

const EXPRESS_SERVER_EXTERNALS = [
	...builtinModules,
	...builtinModules.map((mod) => `node:${mod}`),
	...Object.keys(packageJson.dependencies),
	...Object.keys(packageJson.devDependencies),
	"./server/server.js",
];

/**
 * Compiles `src/express-server.ts` into `dist/express-server.js` and emits the
 * production package manifests after TanStack Start finishes building.
 */
function productionBundlePlugin(): Plugin {
	return {
		name: "production-bundle",
		apply: "build",
		buildApp: {
			order: "post",
			/**
			 * Bundles the Express server entry and copies runtime package files.
			 */
			async handler(builder) {
				const root = builder.config.root;
				const distDir = path.resolve(root, "dist");

				await build({
					root,
					configFile: false,
					publicDir: false,
					resolve: {
						tsconfigPaths: true,
					},
					build: {
						target: "node26",
						outDir: distDir,
						emptyOutDir: false,
						minify: false,
						ssr: true,
						lib: {
							entry: "src/express-server.ts",
							formats: ["es"],
							fileName: "express-server",
						},
						rolldownOptions: {
							external: (id) =>
								EXPRESS_SERVER_EXTERNALS.some(
									(mod) => id === mod || id.startsWith(`${mod}/`),
								),
						},
					},
				});

				await Promise.all([
					writeFile(
						path.join(distDir, "package.json"),
						`${JSON.stringify(
							{
								name: packageJson.name,
								version: packageJson.version,
								type: packageJson.type,
								dependencies: packageJson.dependencies,
							},
							null,
							"\t",
						)}\n`,
					),
					copyFile(
						path.join(root, "package-lock.json"),
						path.join(distDir, "package-lock.json"),
					),
				]);
			},
		},
	};
}
