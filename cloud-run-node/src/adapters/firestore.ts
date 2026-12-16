import { randomUUID } from 'node:crypto';

import { Firestore as GCFirestore } from '@google-cloud/firestore';

import { logger } from '~/lib/logger';
import {
	SpanKind,
	SpanStatusCode,
	trace,
	tracer,
	type Exception,
	type Span,
} from '~/lib/trace';
import type { AtLeast } from '~/types';

////////////////////////////////////////////////////////////////////////////////

interface Book {
	id: string;
	title: string;
	author: string;
}

// Disable the Firestore SDK's automatic OpenTelemetry spans so traces only
// include the explicit `firestore.books.*` spans emitted below.
process.env.FIRESTORE_ENABLE_TRACING ??= 'OFF';

let client = new GCFirestore({ ignoreUndefinedProperties: true });

////////////////////////////////////////////////////////////////////////////////

/**
 * Runs a Firestore books operation inside a client trace span when a parent
 * span is active, attaching `bookId` log context when provided.
 */
async function withBookSpan<T>(
	action: string,
	operation: string,
	callback: (span?: Span) => Promise<T>,
) {
	if (!trace.getActiveSpan()) return callback();

	return tracer.startActiveSpan(
		`firestore.books.${action}`,
		{
			attributes: {
				'db.system.name': 'firestore',
				'db.collection.name': 'books',
				'db.operation.name': operation,
			},
			kind: SpanKind.CLIENT,
		},
		async (span) => {
			try {
				return await callback(span);
			} catch (err) {
				span.recordException(err as Exception);
				span.setStatus({ code: SpanStatusCode.ERROR });
				throw err;
			} finally {
				span.end();
			}
		},
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Fetches every book from the `books` collection.
 */
async function getBooks() {
	return withBookSpan('list', 'get', async (span) => {
		logger.info('Reading books from Firestore');
		let snap = await client.collection('books').get();
		let books = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
		span?.setAttribute('db.response.documents', books.length);
		logger.info('Read books from Firestore', { total: books.length });
		return books as Book[];
	});
}

/**
 * Fetches a single book by ID, returning `null` if it does not exist.
 */
async function getBook({ id }: Pick<Book, 'id'>) {
	logger.addContext({ bookId: id });
	return withBookSpan('get', 'get', async (span) => {
		logger.info('Reading book from Firestore');
		let snap = await client.collection('books').doc(id).get();
		if (!snap.exists) {
			span?.setAttribute('db.response.found', false);
			logger.warn('Book missing in Firestore');
			return null;
		}
		span?.setAttribute('db.response.found', true);
		logger.info('Read book from Firestore');
		return { id: snap.id, ...snap.data() } as Book;
	});
}

/**
 * Creates a new book document with a generated UUID.
 */
async function createBook(payload: Omit<Book, 'id'>) {
	let id = randomUUID();
	logger.addContext({ bookId: id });
	return withBookSpan('create', 'set', async () => {
		logger.info('Writing book to Firestore');
		await client
			.collection('books')
			.doc(id)
			.set({ id, ...payload });
		logger.info('Wrote book to Firestore');
		return true;
	});
}

/**
 * Updates fields on an existing book document by ID.
 */
async function updateBook({ id, ...rest }: AtLeast<Book, 'id'>) {
	logger.addContext({ bookId: id });
	return withBookSpan('update', 'update', async () => {
		logger.info('Updating book in Firestore');
		await client.collection('books').doc(id).update(rest);
		logger.info('Updated book in Firestore');
		return true;
	});
}

/**
 * Deletes a book document by ID.
 */
async function deleteBook({ id }: Pick<Book, 'id'>) {
	logger.addContext({ bookId: id });
	return withBookSpan('delete', 'delete', async () => {
		logger.info('Deleting book from Firestore');
		await client.collection('books').doc(id).delete();
		logger.info('Deleted book from Firestore');
		return true;
	});
}

////////////////////////////////////////////////////////////////////////////////

export let Firestore = {
	getBooks,
	getBook,
	createBook,
	updateBook,
	deleteBook,
};
