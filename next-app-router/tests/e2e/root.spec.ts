// Playwright end-to-end tests for the main pages of the Next.js App Router application.
// This file tests the root (home) page, not-found, and global error handling.

import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

// Test the home page
// Assumes the app is running at http://localhost:3000

test.describe('Home Page', () => {
	const descEn =
		'This page is rendered on the server (React Server Component) and loads data from GitHub before the page is actually rendered in the browser.';
	const descDe =
		'Diese Seite wird auf dem Server gerendert (React Server Component) und lädt Daten von GitHub, bevor die Seite tatsächlich im Browser gerendert wird.';

	test('should display the home page', async ({ page }) => {
		await page.goto('http://localhost:3000/');
		await expect(page).toHaveTitle(/.+/); // Title should not be empty
		await expect(page.locator('body')).toBeVisible();
		// Check for home page description in English or German (not regex, but as substring)
		const bodyText = (await page.locator('body').textContent()) ?? '';
		expect(bodyText.includes(descEn) || bodyText.includes(descDe)).toBeTruthy();
	});

	test('should switch locale via language menu', async ({ page }) => {
		await page.goto('http://localhost:3000/');
		// Open the language menu by aria-label
		await page
			.locator('[aria-label="Language"], [aria-label="Sprache"]')
			.click();
		// Click German by visible text
		await page.locator('text=Deutsch').click();
		await page.waitForLoadState();
		await expect(page.locator('body')).toContainText(descDe);

		// Open the language menu again
		await page
			.locator('[aria-label="Language"], [aria-label="Sprache"]')
			.click();
		// Click English by visible text
		await page.locator('text=English').click();
		await expect(page.locator('body')).toContainText(descEn);
	});

	test('should switch locale via URL', async ({ page }) => {
		// Switch to German
		await page.goto('http://localhost:3000/?hl=de');
		await expect(page.locator('body')).toContainText(descDe);
		// Switch to English
		await page.goto('http://localhost:3000/?hl=en');
		await expect(page.locator('body')).toContainText(descEn);
	});
});

test.describe('Not Found Page', () => {
	test('should show not found with HTTP 404 for unknown route', async ({
		page,
	}) => {
		const response = await page.goto('http://localhost:3000/unknown-route');
		expect(response?.status()).toBe(404);
		// Accept both English and German headings
		const headingEn = 'Sorry, the page you are looking for was not found';
		const headingDe =
			'Die von Ihnen gesuchte Seite wurde leider nicht gefunden';
		await expect(page.locator('body')).toContainText(
			new RegExp(`${headingEn}|${headingDe}`),
		);
	});
});

test.describe('Error Boundary', () => {
	test('should render global-error with HTTP 500 when a page throws', async ({
		page,
	}) => {
		const standaloneDir = path.resolve(process.cwd(), 'standalone');
		const baseDir = fs.existsSync(standaloneDir)
			? standaloneDir
			: process.cwd();
		const dbDir = path.resolve(baseDir, 'tmp');
		const dbFile = path.resolve(dbDir, 'file-system-db.json');
		const hadDbDir = fs.existsSync(dbDir);
		const hadExisting = fs.existsSync(dbFile);
		const previousContent = hadExisting
			? fs.readFileSync(dbFile, 'utf-8')
			: undefined;

		fs.mkdirSync(dbDir, { recursive: true });
		fs.writeFileSync(dbFile, '{invalid-json', 'utf-8');

		try {
			const response = await page.goto('http://localhost:3000/books');
			expect(response?.status()).toBe(500);
			const headingEn = 'Unknown server error';
			const headingDe = 'Unbekannter Serverfehler';
			await expect(page.locator('body')).toContainText(
				new RegExp(`${headingEn}|${headingDe}`),
			);
		} finally {
			if (hadExisting && previousContent !== undefined) {
				fs.writeFileSync(dbFile, previousContent, 'utf-8');
			} else if (fs.existsSync(dbFile)) {
				fs.unlinkSync(dbFile);
			}
			if (!hadDbDir && fs.existsSync(dbDir)) {
				fs.rmSync(dbDir, { recursive: true, force: true });
			}
		}
	});
});
