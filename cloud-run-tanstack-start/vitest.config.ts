import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

/**
 * Configures isolated Node, browser, and integration test projects. Kept
 * separate from `vite.config.ts` so test runs skip unnecessary build plugins.
 */
export default defineConfig({
	resolve: {
		tsconfigPaths: true,
	},
	test: {
		pool: "threads",
		projects: [
			{
				extends: true,
				test: {
					include: ["tests/unit/**/*.unit.{test,spec}.{tsx,ts}"],
					name: "unit-node",
					environment: "node",
				},
			},
			{
				extends: true,
				plugins: [
					tailwindcss(),
					tanstackStart({
						srcDirectory: "src",
						serverFns: {
							disableCsrfMiddlewareWarning: true,
						},
					}),
					react({ compiler: true }),
				],
				optimizeDeps: {
					include: ["@tanstack/react-router", "react-aria-components"],
				},
				test: {
					include: ["tests/unit/**/*.browser.{test,spec}.{tsx,ts}"],
					name: "unit-browser",
					browser: {
						enabled: true,
						headless: true,
						screenshotFailures: false,
						provider: playwright(),
						instances: [{ browser: "chromium" }],
					},
				},
			},
			{
				extends: true,
				test: {
					include: ["tests/integration/**/*.integration.{test,spec}.{tsx,ts}"],
					name: "integration",
					environment: "node",
					testTimeout: 30_000,
					hookTimeout: 30_000,
				},
			},
		],
	},
});
