import { Firestore as GCFirestore } from '@google-cloud/firestore';

import { logger } from '~/lib/logger';

////////////////////////////////////////////////////////////////////////////////

const client = new GCFirestore({ ignoreUndefinedProperties: true });

interface Book {
	id: string;
	title: string;
	author: string;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Fetch every document in the books collection as a Book record.
 */
async function listBooks() {
	logger.info('Listing books from Firestore');
	const { docs } = await client.collection('books').get();
	return docs.map((doc) => ({ id: doc.id, ...doc.data() })) as Book[];
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Firestore adapter for reading job data and closing the gRPC client.
 */
export const Firestore = {
	listBooks,
	// Terminate the Firestore client so the process can exit cleanly.
	async close() {
		await client.terminate();
	},
};
