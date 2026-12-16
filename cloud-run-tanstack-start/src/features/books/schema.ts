import * as v from "valibot";

////////////////////////////////////////////////////////////////////////////////

export const BookSchema = v.object({
	id: v.string(),
	title: v.string(),
	author: v.string(),
	isbn: v.string(),
	description: v.string(),
	publishedYear: v.number(),
	coverImageUrl: v.string(),
	createdAt: v.number(),
	updatedAt: v.number(),
});

export type Book = v.InferOutput<typeof BookSchema>;

////////////////////////////////////////////////////////////////////////////////

export const GetBooksSchema = v.object({
	sort: v.optional(v.picklist(["title", "author", "year"]), undefined),
	limit: v.optional(
		v.pipe(
			v.union([v.string(), v.number()]),
			v.toNumber(),
			v.integer(),
			v.minValue(1),
			v.maxValue(50),
		),
		50,
	),
});

////////////////////////////////////////////////////////////////////////////////

export const GetBookSchema = v.object({
	id: v.string(),
});

////////////////////////////////////////////////////////////////////////////////

export const CreateBookSchema = v.object({
	title: v.pipe(v.string(), v.minLength(2)),
	author: v.pipe(v.string(), v.minLength(2)),
	isbn: v.pipe(v.string(), v.check(isValidISBN)),
	publishedYear: v.pipe(
		v.union([v.string(), v.number()]),
		v.toNumber(),
		v.check(isValidPublishedYear),
	),
	description: v.optional(v.pipe(v.string(), v.check(isValidDescription))),
	coverImageUrl: v.optional(v.pipe(v.string(), v.check(isValidCoverImageUrl))),
});

////////////////////////////////////////////////////////////////////////////////

export const UpdateBookSchema = v.object({
	id: v.string(),
	...v.partial(CreateBookSchema).entries,
});

////////////////////////////////////////////////////////////////////////////////

export const DeleteBookSchema = v.object({
	id: v.string(),
});

////////////////////////////////////////////////////////////////////////////////

/**
 * Checks whether an input matches a normalized ISBN-10 or ISBN-13 pattern.
 */
function isValidISBN(isbn: string): boolean {
	return /^(\d{9}[\dX]|\d{13})$/.test(normalizeISBN(isbn));
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Accepts either an empty description or one with at least 10 characters.
 */
function isValidDescription(description: string) {
	return description === "" || description.length >= 10;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Accepts either an empty string or a syntactically valid URL.
 */
function isValidCoverImageUrl(url: string) {
	if (url === "") return true;

	try {
		new URL(url);
		return true;
	} catch {
		return false;
	}
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Checks that a published year is an integer from 1000 up to this year.
 */
function isValidPublishedYear(year: number) {
	return (
		Number.isInteger(year) && year >= 1000 && year <= new Date().getFullYear()
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Strips hyphens and whitespace and uppercases an ISBN so formatting variants
 * map to the same canonical key.
 */
export function normalizeISBN(isbn: string) {
	return isbn.replace(/[-\s]/g, "").toUpperCase();
}
