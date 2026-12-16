import { mutationOptions, queryOptions } from "@tanstack/react-query";
import { isNotFound, notFound, rootRouteId } from "@tanstack/react-router";
import * as v from "valibot";

import {
	CreateBookSchema,
	DeleteBookSchema,
	GetBookSchema,
	GetBooksSchema,
	UpdateBookSchema,
} from "~/features/books/schema";
import {
	createBook,
	deleteBook,
	getBook,
	getBooks,
	updateBook,
} from "~/features/books/server";
import { toMutationError, validateFormData } from "~/lib/valibot";

////////////////////////////////////////////////////////////////////////////////
// Query Options

/**
 * Builds React Query options for listing books by sort order and page limit.
 */
export const booksQueryOptions = (data: v.InferInput<typeof GetBooksSchema>) =>
	queryOptions({
		queryKey: ["books", data.sort, data.limit ?? 50],
		queryFn: () => getBooks({ data }),
	});

/**
 * Builds React Query options for fetching one book, throwing a root 404 when
 * missing and disabling retries on the server or for 404 responses.
 */
export const bookQueryOptions = (data: v.InferInput<typeof GetBookSchema>) =>
	queryOptions({
		queryKey: ["book", data.id],
		queryFn: async () => {
			const book = await getBook({ data });
			if (!book) throw notFound({ routeId: rootRouteId });
			return book;
		},
		retry: (failureCount, error) =>
			typeof window !== "undefined" && !isNotFound(error) && failureCount < 3,
	});

////////////////////////////////////////////////////////////////////////////////
// Mutation Options

/**
 * Builds React Query mutation options for creating a book from form data.
 */
export const createBookMutationOpts = () =>
	mutationOptions<
		Awaited<ReturnType<typeof createBook>>,
		{ issues: v.FlatErrors<typeof CreateBookSchema> },
		FormData
	>({
		mutationFn: async (payload) => {
			const data = validateFormData(CreateBookSchema, payload, {
				keepEmpty: false,
			});
			try {
				return await createBook({ data });
			} catch (error: unknown) {
				throw toMutationError(CreateBookSchema, error);
			}
		},
		meta: {
			invalidates: [["books"]],
		},
	});

////////////////////////////////////////////////////////////////////////////////

/**
 * Builds React Query mutation options for updating a book from form data.
 */
export const updateBookMutationOpts = (
	data: v.InferInput<typeof UpdateBookSchema>,
) =>
	mutationOptions<
		Awaited<ReturnType<typeof updateBook>>,
		{ issues: v.FlatErrors<typeof UpdateBookSchema> },
		FormData
	>({
		mutationFn: async (payload) => {
			const parsed = validateFormData(UpdateBookSchema, payload, {
				keepEmpty: true,
			});
			try {
				return await updateBook({ data: parsed });
			} catch (error: unknown) {
				throw toMutationError(UpdateBookSchema, error);
			}
		},
		meta: {
			invalidates: [["books"], ["book", data.id]],
		},
	});

////////////////////////////////////////////////////////////////////////////////

/**
 * Builds React Query mutation options for deleting a book by ID.
 */
export const deleteBookMutationOpts = (
	data: v.InferInput<typeof DeleteBookSchema>,
) =>
	mutationOptions<
		Awaited<ReturnType<typeof deleteBook>>,
		{ issues: v.FlatErrors<typeof DeleteBookSchema> }
	>({
		mutationFn: async () => {
			try {
				return await deleteBook({ data });
			} catch (error: unknown) {
				throw toMutationError(DeleteBookSchema, error);
			}
		},
		meta: {
			invalidates: [["books"], ["book", data.id]],
		},
	});
