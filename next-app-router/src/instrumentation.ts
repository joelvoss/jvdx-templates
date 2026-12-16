/**
 * Next.js instrumentation hook. Validates required server environment variables
 * on Node.js startup so misconfigured Cloud Run revisions fail fast.
 */
export async function register() {
	if (process.env.NEXT_RUNTIME === 'nodejs') {
		const { validateRuntimeConfig } = await import('./instrumentation-node');
		validateRuntimeConfig();
	}
}
