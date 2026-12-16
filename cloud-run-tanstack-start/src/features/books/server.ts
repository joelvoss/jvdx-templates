import { createServerFn } from "@tanstack/react-start";
import * as v from "valibot";

import {
	type Book,
	BookSchema,
	CreateBookSchema,
	DeleteBookSchema,
	GetBookSchema,
	GetBooksSchema,
	normalizeISBN,
	UpdateBookSchema,
} from "~/features/books/schema";
import { firestore } from "~/lib/firestore";

////////////////////////////////////////////////////////////////////////////////

const BOOKS_COLLECTION = "books";
const BOOK_ISBN_INDEX_COLLECTION = "book_isbns";
const SORT_ORDER = {
	title: ["title", "asc"],
	author: ["author", "asc"],
	year: ["publishedYear", "desc"],
} as const;

////////////////////////////////////////////////////////////////////////////////

/**
 * Lists books from Firestore with optional sorting and an upper limit.
 */
export const getBooks = createServerFn({ method: "GET" })
	.validator(GetBooksSchema)
	.handler(async ({ data }) => {
		let colRef: FirebaseFirestore.Query =
			firestore.collection(BOOKS_COLLECTION);
		if (data?.sort) {
			const [field, direction] = SORT_ORDER[data.sort];
			colRef = colRef.orderBy(field, direction);
		}
		colRef = colRef.limit(data?.limit ?? 50);

		const snap = await colRef.get();
		return snap.docs.map((doc) =>
			v.parse(BookSchema, { id: doc.id, ...doc.data() }),
		);
	});

////////////////////////////////////////////////////////////////////////////////

/**
 * Loads a single book document by ID, returning null if it does not exist.
 */
export const getBook = createServerFn({ method: "GET" })
	.validator(GetBookSchema)
	.handler(async ({ data }) => {
		const snap = await firestore
			.collection(BOOKS_COLLECTION)
			.doc(data.id)
			.get();
		if (!snap.exists) return null;
		return v.parse(BookSchema, { id: snap.id, ...snap.data() });
	});

////////////////////////////////////////////////////////////////////////////////

/**
 * Creates a book and reserves its normalized ISBN in a Firestore transaction
 * so ISBN uniqueness is enforced without scanning the collection.
 */
export const createBook = createServerFn({ method: "POST" })
	.validator(CreateBookSchema)
	.handler(async ({ data }) => {
		const now = Date.now();
		const bookRef = firestore.collection(BOOKS_COLLECTION).doc();
		const book: Book = {
			id: bookRef.id,
			description: "",
			coverImageUrl: "",
			...data,
			createdAt: now,
			updatedAt: now,
		};

		await firestore.runTransaction(async (transaction) => {
			const isbnRef = firestore
				.collection(BOOK_ISBN_INDEX_COLLECTION)
				.doc(normalizeISBN(book.isbn));
			const existingIsbn = await transaction.get(isbnRef);

			if (existingIsbn.exists) {
				throw new Error("A book with this ISBN already exists.");
			}

			transaction.set(bookRef, book);
			transaction.set(isbnRef, { bookId: book.id });
		});

		return book;
	});

////////////////////////////////////////////////////////////////////////////////

/**
 * Updates an existing book in a transaction, atomically swapping its ISBN
 * index entry when the ISBN changes and rejecting collisions.
 */
export const updateBook = createServerFn({ method: "POST" })
	.validator(UpdateBookSchema)
	.handler(async ({ data }) => {
		const { id, ...updates } = data;
		const docRef = firestore.collection(BOOKS_COLLECTION).doc(id);

		return firestore.runTransaction(async (transaction) => {
			const doc = await transaction.get(docRef);
			if (!doc.exists) {
				throw new Error("Book not found");
			}

			const currentBook = v.parse(BookSchema, doc.data());
			const book: Book = {
				...currentBook,
				...updates,
				updatedAt: Date.now(),
			};

			const currentIsbnKey = normalizeISBN(currentBook.isbn);
			const nextIsbnKey = normalizeISBN(book.isbn);
			if (currentIsbnKey !== nextIsbnKey) {
				const currentIsbnRef = firestore
					.collection(BOOK_ISBN_INDEX_COLLECTION)
					.doc(currentIsbnKey);
				const currentIsbn = await transaction.get(currentIsbnRef);
				const nextIsbnRef = firestore
					.collection(BOOK_ISBN_INDEX_COLLECTION)
					.doc(nextIsbnKey);
				const nextIsbn = await transaction.get(nextIsbnRef);
				if (nextIsbn.exists) {
					throw new Error("A book with this ISBN already exists.");
				}

				if (currentIsbn.data()?.bookId === id) {
					transaction.delete(currentIsbnRef);
				}
				transaction.set(nextIsbnRef, { bookId: id });
			}

			transaction.update(docRef, book);
			return book;
		});
	});

////////////////////////////////////////////////////////////////////////////////

/**
 * Deletes a book and its ISBN index entry in a transaction, ignoring missing
 * records so repeated deletes stay idempotent.
 */
export const deleteBook = createServerFn({ method: "POST" })
	.validator(DeleteBookSchema)
	.handler(async ({ data }) => {
		const docRef = firestore.collection(BOOKS_COLLECTION).doc(data.id);

		await firestore.runTransaction(async (transaction) => {
			const doc = await transaction.get(docRef);
			if (!doc.exists) return;

			const book = v.parse(BookSchema, doc.data());
			transaction.delete(docRef);
			transaction.delete(
				firestore
					.collection(BOOK_ISBN_INDEX_COLLECTION)
					.doc(normalizeISBN(book.isbn)),
			);
		});
	});
