import { Hono } from 'hono';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { HTTPException } from '~/lib/http-exception';
import { books } from '~/routes/books';

////////////////////////////////////////////////////////////////////////////////
// Mocks

let firestoreMocks = vi.hoisted(() => ({
	getBooks: vi.fn(),
	createBook: vi.fn(),
	getBook: vi.fn(),
	updateBook: vi.fn(),
	deleteBook: vi.fn(),
}));

vi.mock('~/adapters/firestore', () => ({ Firestore: firestoreMocks }));

////////////////////////////////////////////////////////////////////////////////

/**
 * Creates an app mounting `/v1/books` with JSON error handling.
 */
function createApp() {
	let app = new Hono();
	app.onError((err) => {
		let httpErr =
			err instanceof HTTPException
				? err
				: new HTTPException(500, {
						code: 'INTERNAL_SERVER_ERROR',
						message: err.message,
					});
		return httpErr.getResponse();
	});
	app.route('/v1/books', books);
	return app;
}

/**
 * Sends a JSON POST request to the given path on the test app.
 */
function postJson(app: Hono, path: string, payload: unknown) {
	return app.request(path, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(payload),
	});
}

////////////////////////////////////////////////////////////////////////////////

describe('books routes', () => {
	let app: Hono;

	beforeEach(() => {
		vi.resetAllMocks();
		app = createApp();
	});

	test('GET /v1/books returns all books with total count and cache headers', async () => {
		let items = [
			{ id: '1', title: 'The Pragmatic Programmer', author: 'Andy Hunt' },
			{ id: '2', title: 'Clean Code', author: 'Robert C. Martin' },
		];
		firestoreMocks.getBooks.mockResolvedValueOnce(items);

		let response = await app.request('/v1/books');

		expect(response.status).toBe(200);
		expect(firestoreMocks.getBooks).toHaveBeenCalledTimes(1);
		expect(response.headers.get('Cache-Control')).toBe(
			'public, max-age=300, s-maxage=600, stale-while-revalidate',
		);
		expect(await response.json()).toEqual({
			books: items,
			total: items.length,
		});
	});

	test('GET /v1/books/:id returns the requested book when it exists', async () => {
		let book = {
			id: 'book-123',
			title: 'Test Driven Development',
			author: 'Kent Beck',
		};
		firestoreMocks.getBook.mockResolvedValueOnce(book);

		let response = await app.request('/v1/books/book-123');

		expect(response.status).toBe(200);
		expect(firestoreMocks.getBook).toHaveBeenCalledWith({ id: 'book-123' });
		expect(await response.json()).toEqual(book);
	});

	test('GET /v1/books/:id returns 404 when the book does not exist', async () => {
		firestoreMocks.getBook.mockResolvedValueOnce(null);

		let response = await app.request('/v1/books/missing');

		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({
			code: 'NOT_FOUND',
			message: "Book with ID 'missing' not found",
		});
	});

	test('POST /v1/books creates a book when payload is valid', async () => {
		firestoreMocks.createBook.mockResolvedValueOnce(true);

		let payload = { title: 'New Book', author: 'New Author' };
		let response = await postJson(app, '/v1/books', payload);

		expect(response.status).toBe(200);
		expect(firestoreMocks.createBook).toHaveBeenCalledWith(payload);
		expect(await response.json()).toEqual({ message: 'ok' });
	});

	test('POST /v1/books returns a validation error for invalid payloads', async () => {
		let response = await postJson(app, '/v1/books', {
			title: 'Incomplete Book',
		});

		expect(response.status).toBe(400);
		expect(firestoreMocks.createBook).not.toHaveBeenCalled();
		expect(await response.json()).toEqual({
			code: 'VALIDATION_ERROR',
			message: 'Invalid key: Expected "author" but received undefined',
		});
	});

	test('POST /v1/books/:id updates a book when payload is valid', async () => {
		firestoreMocks.updateBook.mockResolvedValueOnce(true);

		let payload = { title: 'Updated Title', author: 'Updated Author' };
		let response = await postJson(app, '/v1/books/book-123', payload);

		expect(response.status).toBe(200);
		expect(firestoreMocks.updateBook).toHaveBeenCalledWith({
			id: 'book-123',
			...payload,
		});
		expect(await response.json()).toEqual({ message: 'ok' });
	});

	test('POST /v1/books/:id returns 404 when the book update fails with code 5', async () => {
		firestoreMocks.updateBook.mockRejectedValueOnce({ code: 5 });

		let response = await postJson(app, '/v1/books/book-404', {
			title: 'Updated Title',
		});

		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({
			code: 'NOT_FOUND',
			message: "Book with ID 'book-404' not found",
		});
	});

	test('DELETE /v1/books/:id deletes a book and returns ok', async () => {
		firestoreMocks.deleteBook.mockResolvedValueOnce(true);

		let response = await app.request('/v1/books/book-123', {
			method: 'DELETE',
		});

		expect(response.status).toBe(200);
		expect(firestoreMocks.deleteBook).toHaveBeenCalledWith({ id: 'book-123' });
		expect(await response.json()).toEqual({ message: 'ok' });
	});
});
