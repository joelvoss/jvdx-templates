/// <reference types="vitest/config" />

import { copyFile, writeFile } from 'node:fs/promises';
import { join, parse, resolve } from 'node:path';

import { defineConfig, type Plugin } from 'vite';

import packageJson from './package.json' with { type: 'json' };

////////////////////////////////////////////////////////////////////////////////

export default defineConfig({
	resolve: {
		alias: {
			'~/': `${resolve(import.meta.dirname, 'src')}/`,
		},
	},
	build: {
		minify: false,
		lib: {
			entry: resolve(import.meta.dirname, packageJson.source),
			formats: ['es'],
			fileName: parse(packageJson.module).name,
		},
		rollupOptions: {
			external: Object.keys(packageJson.dependencies),
		},
		ssr: true,
	},
	plugins: [productionBundlePlugin()],
	test: {
		silent: 'passed-only',
	},
});

////////////////////////////////////////////////////////////////////////////////

/**
 * Emits the production `package.json` and copies `package-lock.json` into the
 * build output directory so container builds install only runtime dependencies.
 */
function productionBundlePlugin(): Plugin {
	let root = import.meta.dirname;
	let outDir = resolve(root, 'dist');

	return {
		name: 'production-bundle',
		apply: 'build',
		configResolved(config) {
			root = config.root;
			outDir = resolve(root, config.build.outDir);
		},
		async closeBundle() {
			const prodPackageJson = {
				name: packageJson.name,
				version: packageJson.version,
				type: packageJson.type,
				dependencies: packageJson.dependencies,
			};

			await Promise.all([
				writeFile(
					join(outDir, 'package.json'),
					`${JSON.stringify(prodPackageJson, null, 2)}\n`,
				),
				copyFile(
					join(root, 'package-lock.json'),
					join(outDir, 'package-lock.json'),
				),
			]);
		},
	};
}
