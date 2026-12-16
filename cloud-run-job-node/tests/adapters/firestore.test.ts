import { beforeEach, describe, expect, test, vi } from 'vitest';

import { Firestore } from '~/adapters/firestore';

////////////////////////////////////////////////////////////////////////////////
// Mocks

const mocks = vi.hoisted(() => ({
	collection: vi.fn(),
	get: vi.fn(),
	terminate: vi.fn(),
	info: vi.fn(),
}));

vi.mock('@google-cloud/firestore', () => ({
	Firestore: class {
		collection = mocks.collection;
		terminate = mocks.terminate;
	},
}));

vi.mock('~/lib/logger', () => ({
	logger: { info: mocks.info },
}));

////////////////////////////////////////////////////////////////////////////////
// Tests

describe('Firestore adapter', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.collection.mockReturnValue({ get: mocks.get });
		mocks.terminate.mockResolvedValue(undefined);
	});

	describe('listBooks', () => {
		test('reads every document from the books collection', async () => {
			mocks.get.mockResolvedValue({
				docs: [
					{
						id: 'book-1',
						data: () => ({ title: 'Dune', author: 'Frank Herbert' }),
					},
					{
						id: 'book-2',
						data: () => ({ title: 'Neuromancer', author: 'William Gibson' }),
					},
				],
			});

			const books = await Firestore.listBooks();

			expect(mocks.info).toHaveBeenCalledWith('Listing books from Firestore');
			expect(mocks.collection).toHaveBeenCalledWith('books');
			expect(mocks.get).toHaveBeenCalledTimes(1);
			expect(books).toEqual([
				{ id: 'book-1', title: 'Dune', author: 'Frank Herbert' },
				{ id: 'book-2', title: 'Neuromancer', author: 'William Gibson' },
			]);
		});

		test('returns an empty list when the collection has no documents', async () => {
			mocks.get.mockResolvedValue({ docs: [] });

			expect(await Firestore.listBooks()).toEqual([]);
		});

		test('lets Firestore read failures reject to the caller', async () => {
			const error = new Error('Firestore unavailable');
			mocks.get.mockRejectedValue(error);

			await expect(Firestore.listBooks()).rejects.toThrow(error);
		});
	});

	describe('close', () => {
		test('closes the Firestore client', async () => {
			await Firestore.close();

			expect(mocks.terminate).toHaveBeenCalledTimes(1);
		});
	});
});
