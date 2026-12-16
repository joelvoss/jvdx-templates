// In-memory Firestore stub substituted for `~/lib/firestore` by Vite's
// `fakeFirestorePlugin` in `site-integration-server.mjs`.
import { type Book, normalizeISBN } from "~/features/books/schema";

////////////////////////////////////////////////////////////////////////////////

type DocData = Record<string, unknown>;
type Order = { field: string; direction: "asc" | "desc" };

const store = new Map<string, Map<string, DocData>>();
let autoIdCounter = 1;
let nextFailure: {
	operation: "read" | "write" | "delete" | "any";
	message: string;
	persistent: boolean;
} | null = null;

/**
 * Returns the named in-memory collection map, creating it if absent.
 */
function ensureCollection(name: string) {
	let collection = store.get(name);
	if (!collection) {
		collection = new Map();
		store.set(name, collection);
	}
	return collection;
}

/**
 * Throws the injected failure if it matches the requested operation type.
 */
function consumeFailure(operation: "read" | "write" | "delete") {
	if (
		nextFailure &&
		(nextFailure.operation === "any" || nextFailure.operation === operation)
	) {
		const { message, persistent } = nextFailure;
		if (!persistent) nextFailure = null;
		throw new Error(message);
	}
}

/**
 * Normalizes a Firestore field value into a sortable string or number.
 */
function toComparable(value: unknown) {
	return typeof value === "number" || typeof value === "string"
		? value
		: String(value);
}

/**
 * Minimal Firestore `DocumentSnapshot` double backed by cloned plain data.
 */
class DocumentSnapshot {
	id: string;
	private _data?: DocData;

	/**
	 * Stores the document ID and optional backing record.
	 */
	constructor(id: string, data?: DocData) {
		this.id = id;
		this._data = data;
	}

	/**
	 * Reports whether a record exists for this document ID.
	 */
	get exists() {
		return this._data !== undefined;
	}

	/**
	 * Returns a deep copy of the document record, or undefined if missing.
	 */
	data() {
		return this._data ? structuredClone(this._data) : undefined;
	}
}

/**
 * Minimal Firestore `Query` double supporting `orderBy` and `limit`.
 */
class Query {
	protected _collection: string;
	protected _orders: Order[];
	protected _limit: number;

	/**
	 * Initializes a query against a collection with optional order and limit.
	 */
	constructor(
		collection: string,
		orders: Order[] = [],
		limit = Number.POSITIVE_INFINITY,
	) {
		this._collection = collection;
		this._orders = orders;
		this._limit = limit;
	}

	/**
	 * Returns a new query with an additional ordering clause appended.
	 */
	orderBy(field: string, direction: "asc" | "desc" = "asc") {
		return new Query(
			this._collection,
			[...this._orders, { field, direction }],
			this._limit,
		);
	}

	/**
	 * Returns a new query capped at `count` documents.
	 */
	limit(count: number) {
		return new Query(this._collection, this._orders, count);
	}

	/**
	 * Evaluates ordering and limits against the in-memory collection.
	 */
	async get() {
		consumeFailure("read");
		const col = ensureCollection(this._collection);
		const docs = Array.from(col.entries()).map(
			([id, data]) => new DocumentSnapshot(id, data),
		);

		if (this._orders.length > 0) {
			docs.sort((a, b) => {
				for (const order of this._orders) {
					const aVal = order.field === "id" ? a.id : a.data()?.[order.field];
					const bVal = order.field === "id" ? b.id : b.data()?.[order.field];
					if (aVal === bVal) continue;
					const dir = order.direction === "asc" ? 1 : -1;
					if (aVal === undefined) return dir;
					if (bVal === undefined) return -dir;
					return toComparable(aVal) < toComparable(bVal) ? -dir : dir;
				}
				return 0;
			});
		}

		return { docs: docs.slice(0, this._limit) };
	}
}

/**
 * Minimal Firestore `DocumentReference` double for CRUD operations.
 */
class DocumentReference {
	private _collection: string;
	private _id: string;

	/**
	 * Points at a single document inside the named in-memory collection.
	 */
	constructor(collection: string, id: string) {
		this._collection = collection;
		this._id = id;
	}

	/**
	 * Returns this document's ID.
	 */
	get id() {
		return this._id;
	}

	/**
	 * Fetches a snapshot of this document from the in-memory store.
	 */
	async get() {
		consumeFailure("read");
		return new DocumentSnapshot(
			this._id,
			ensureCollection(this._collection).get(this._id),
		);
	}

	/**
	 * Overwrites this document with a deep clone of `data`.
	 */
	set(data: DocData) {
		consumeFailure("write");
		ensureCollection(this._collection).set(this._id, structuredClone(data));
	}

	/**
	 * Shallow-merges `data` into the existing document record.
	 */
	update(data: DocData) {
		consumeFailure("write");
		const col = ensureCollection(this._collection);
		const existing = col.get(this._id) ?? {};
		col.set(this._id, structuredClone({ ...existing, ...data }));
	}

	/**
	 * Removes this document from its collection.
	 */
	delete() {
		consumeFailure("delete");
		ensureCollection(this._collection).delete(this._id);
	}
}

/**
 * Minimal Firestore `CollectionReference` double with auto-ID generation.
 */
class CollectionReference extends Query {
	/**
	 * Returns a document reference for an explicit or auto-generated ID.
	 */
	doc(id?: string) {
		return new DocumentReference(
			this._collection,
			id ?? `book-${autoIdCounter++}`,
		);
	}
}

/**
 * In-memory Firestore client double used by unit and integration tests.
 */
export class InMemoryFirestore {
	/**
	 * Accepts and ignores SDK client options for constructor compatibility.
	 */
	constructor(_options?: Record<string, unknown>) {}

	/**
	 * Returns a `CollectionReference` for the given collection name.
	 */
	collection(name: string) {
		return new CollectionReference(name);
	}

	/**
	 * Returns a `DocumentReference` for a `collection/id` document path.
	 */
	doc(path: string) {
		const [collection, id] = path.split("/");
		return new DocumentReference(collection, id);
	}

	/**
	 * Executes a transaction callback against the in-memory references.
	 */
	async runTransaction<T>(
		fn: (transaction: {
			get: (ref: DocumentReference | Query) => Promise<unknown>;
			set: (ref: DocumentReference, data: DocData) => void;
			update: (ref: DocumentReference, data: DocData) => void;
			delete: (ref: DocumentReference) => void;
		}) => Promise<T>,
	) {
		return fn({
			get: (ref) => ref.get(),
			set: (ref, data) => ref.set(data),
			update: (ref, data) => ref.update(data),
			delete: (ref) => ref.delete(),
		});
	}
}

////////////////////////////////////////////////////////////////////////////////

export const firestore = new InMemoryFirestore();

/**
 * Clears all collections, resets IDs/failures, and seeds books + ISBNs.
 */
export function resetFirestore(books: Book[] = []) {
	store.clear();
	autoIdCounter = books.length + 1;
	nextFailure = null;

	const booksCol = ensureCollection("books");
	const isbnsCol = ensureCollection("book_isbns");
	for (const book of books) {
		booksCol.set(book.id, structuredClone(book) as unknown as DocData);
		isbnsCol.set(normalizeISBN(book.isbn), { bookId: book.id });
	}
}

/**
 * Schedules a simulated Firestore error for matching operations.
 */
export function failNextFirestoreOperation(
	operation: "read" | "write" | "delete" | "any",
	message: string,
	persistent = false,
) {
	nextFailure = { operation, message, persistent };
}

/**
 * Returns deep-cloned copies of every book currently stored in memory.
 */
export function snapshotBooks(): Book[] {
	const booksCol = store.get("books");
	if (!booksCol) return [];
	return Array.from(booksCol.values()).map((doc) =>
		structuredClone(doc),
	) as unknown as Book[];
}
