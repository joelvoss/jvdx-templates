import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateRuntimeConfig } from '@/instrumentation-node';
import { log } from '@/lib/logger';

describe('validateRuntimeConfig', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
	});

	it('skips validation outside production and during next build', () => {
		const exitSpy = vi
			.spyOn(process, 'exit')
			.mockImplementation((() => undefined) as never);
		const errorSpy = vi.spyOn(log, 'error').mockImplementation(() => {});

		vi.stubEnv('NODE_ENV', 'development');
		validateRuntimeConfig(['MISSING_VAR']);
		expect(exitSpy).not.toHaveBeenCalled();

		vi.stubEnv('NODE_ENV', 'production');
		vi.stubEnv('NEXT_PHASE', 'phase-production-build');
		validateRuntimeConfig(['MISSING_VAR']);
		expect(exitSpy).not.toHaveBeenCalled();
		expect(errorSpy).not.toHaveBeenCalled();
	});

	it('logs structured error and exits(1) when required production vars are missing', () => {
		vi.stubEnv('NODE_ENV', 'production');
		vi.stubEnv('NEXT_PHASE', '');
		vi.stubEnv('REQUIRED_SECRET', '');

		const errorSpy = vi.spyOn(log, 'error').mockImplementation(() => {});
		const exitSpy = vi
			.spyOn(process, 'exit')
			.mockImplementation((() => undefined) as never);

		validateRuntimeConfig(['REQUIRED_SECRET', 'ANOTHER_SECRET']);

		expect(errorSpy).toHaveBeenCalledWith(
			'Missing required production environment variables: REQUIRED_SECRET, ANOTHER_SECRET',
		);
		expect(exitSpy).toHaveBeenCalledWith(1);
	});

	it('succeeds when all required production vars are present', () => {
		vi.stubEnv('NODE_ENV', 'production');
		vi.stubEnv('NEXT_PHASE', '');
		vi.stubEnv('REQUIRED_SECRET', 'configured-secret');

		const errorSpy = vi.spyOn(log, 'error').mockImplementation(() => {});
		const exitSpy = vi
			.spyOn(process, 'exit')
			.mockImplementation((() => undefined) as never);

		validateRuntimeConfig(['REQUIRED_SECRET']);

		expect(errorSpy).not.toHaveBeenCalled();
		expect(exitSpy).not.toHaveBeenCalled();
	});
});
