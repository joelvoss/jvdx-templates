import { fileURLToPath } from 'node:url';

import { Firestore } from '~/adapters/firestore';
import { logger } from '~/lib/logger';

////////////////////////////////////////////////////////////////////////////////

/**
 * Execute the job workload and close Firestore before returning, letting
 * errors propagate to the process boundary or test caller.
 */
export async function main() {
	try {
		logger.info('Cloud Run job started');
		const books = await Firestore.listBooks();
		logger.info('Cloud Run job finished', { processedBooks: books.length });
	} finally {
		await Firestore.close();
	}
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Run the job at the Cloud Run process boundary with task logging context,
 * signal handling, structured error logging, and a non-zero exit on failure.
 */
export async function run() {
	const taskContext = {
		taskIndex: Number(process.env.CLOUD_RUN_TASK_INDEX ?? 0),
		taskAttempt: Number(process.env.CLOUD_RUN_TASK_ATTEMPT ?? 0),
	};

	return logger.withContext(taskContext, async () => {
		let shuttingDown = false;

		/**
		 * Close Firestore once and exit non-zero on a termination signal.
		 */
		async function onShutdownSignal(signal: NodeJS.Signals) {
			if (shuttingDown) return;
			shuttingDown = true;
			logger.warn(`Received ${signal}, shutting down`, { signal });
			try {
				await Firestore.close();
			} catch (error) {
				logger.error('Error closing Firestore during shutdown', { error });
			} finally {
				process.exit(1);
			}
		}

		process.on('SIGTERM', onShutdownSignal);
		process.on('SIGINT', onShutdownSignal);

		try {
			await main();
		} catch (error) {
			const message = error instanceof Error ? error.message : 'Unknown error';
			logger.error(message, { error });
			process.exitCode = 1;
		} finally {
			process.off('SIGTERM', onShutdownSignal);
			process.off('SIGINT', onShutdownSignal);
		}
	});
}

////////////////////////////////////////////////////////////////////////////////

// NOTE(joel): Run the job if this file is the entry point.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
	run();
}
