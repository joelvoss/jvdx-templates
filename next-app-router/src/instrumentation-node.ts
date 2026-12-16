import { log } from '@/lib/logger';

////////////////////////////////////////////////////////////////////////////////

/**
 * List of environment variables that must be non-empty in production.
 * Add service-specific secrets here (for example `SESSION_SECRET`) before
 * deploying to production.
 */
export const REQUIRED_PRODUCTION_ENV_VARS: readonly string[] = [];

////////////////////////////////////////////////////////////////////////////////

/**
 * Validates that all required runtime environment variables are configured in
 * production. Skips checks outside production or during `next build`.
 */
export function validateRuntimeConfig(
	requiredVars: readonly string[] = REQUIRED_PRODUCTION_ENV_VARS,
) {
	if (
		process.env.NODE_ENV !== 'production' ||
		process.env.NEXT_PHASE === 'phase-production-build'
	) {
		return;
	}

	const missing = requiredVars.filter(key => {
		const value = process.env[key];
		return !value || value.trim().length === 0;
	});

	if (missing.length > 0) {
		log.error(
			`Missing required production environment variables: ${missing.join(', ')}`,
		);
		process.exit(1);
	}
}
