import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FileSystemDBClient } from '@/db/file-system-db';

describe('FileSystemDBClient', () => {
	let tempDir: string | undefined;

	afterEach(() => {
		vi.useRealTimers();
		if (tempDir && fs.existsSync(tempDir)) {
			fs.rmSync(tempDir, { recursive: true, force: true });
		}
		tempDir = undefined;
	});

	it('initializes the database file when the directory already exists empty', async () => {
		tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-db-test-'));
		const dbDir = path.join(tempDir, 'tmp');
		const dbFile = path.join(dbDir, 'file-system-db.json');
		fs.mkdirSync(dbDir);

		vi.useFakeTimers();
		const db = new FileSystemDBClient(dbDir);
		const itemsPromise = db.getItems();
		await vi.runAllTimersAsync();

		await expect(itemsPromise).resolves.toEqual({});
		expect(fs.existsSync(dbFile)).toBe(true);
		expect(JSON.parse(fs.readFileSync(dbFile, 'utf-8'))).toEqual({});
	});
});
