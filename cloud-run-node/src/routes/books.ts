import { Hono } from 'hono';
import { validator } from 'hono/validator';
import * as v from 'valibot';

import { Firestore } from '~/adapters/firestore';
import { cacheControl } from '~/lib/cache-control';
import { HTTPException } from '~/lib/http-exception';
import { validate } from '~/lib/validate';
import type { Variables } from '~/types';

////////////////////////////////////////////////////////////////////////////////

export let books = new Hono<{ Variables: Variables }>();

let CreateBookSchema = v.object({
	title: v.string(),
	author: v.string(),
});

let UpdateBookSchema = v.pipe(
	v.object({
		title: v.optional(v.string()),
		author: v.optional(v.string()),
	}),
	v.check(
		(input) => input.title !== undefined || input.author !== undefined,
		'At least one field (title or author) must be provided',
	),
);

/**
 * Builds a 404 exception for a missing book ID.
 */
function bookNotFound(id: string) {
	return new HTTPException(404, {
		code: 'NOT_FOUND',
		message: `Book with ID '${id}' not found`,
	});
}

////////////////////////////////////////////////////////////////////////////////

books.get('/', cacheControl(), async (c) => {
	let items = await Firestore.getBooks();
	return c.json({ books: items, total: items.length });
});

books.post(
	'/',
	validator('json', (value) => validate(CreateBookSchema, value)),
	async (c) => {
		await Firestore.createBook(c.req.valid('json'));
		return c.json({ message: 'ok' });
	},
);

books.get('/:id', cacheControl(), async (c) => {
	let id = c.req.param('id');
	let book = await Firestore.getBook({ id });
	if (!book) throw bookNotFound(id);
	return c.json(book);
});

books.post(
	'/:id',
	validator('json', (value) => validate(UpdateBookSchema, value)),
	async (c) => {
		let id = c.req.param('id');
		try {
			await Firestore.updateBook({ id, ...c.req.valid('json') });
		} catch (err) {
			// Firestore gRPC status 5 indicates NOT_FOUND.
			if ((err as { code?: number }).code === 5) throw bookNotFound(id);
			throw err;
		}
		return c.json({ message: 'ok' });
	},
);

books.delete('/:id', async (c) => {
	await Firestore.deleteBook({ id: c.req.param('id') });
	return c.json({ message: 'ok' });
});
