import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	createLogger,
	extractTraceContext,
	log,
	withTraceContext,
} from '@/lib/logger';

describe('log', () => {
	let spy: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		spy = vi.spyOn(console, 'log').mockImplementation(() => {});
	});
	afterEach(() => {
		spy.mockRestore();
		vi.unstubAllEnvs();
	});

	it('logs info with INFO severity', () => {
		log.info('info message');
		expect(spy).toHaveBeenCalledWith(
			JSON.stringify({ severity: 'INFO', message: 'info message' }),
		);
	});

	it('logs warning with WARNING severity', () => {
		log.warn('warn message');
		expect(spy).toHaveBeenCalledWith(
			JSON.stringify({ severity: 'WARNING', message: 'warn message' }),
		);
	});

	it('logs error with ERROR severity', () => {
		log.error('error message');
		expect(spy).toHaveBeenCalledWith(
			JSON.stringify({ severity: 'ERROR', message: 'error message' }),
		);
	});

	it('supports optional structured context and object messages', () => {
		log.info('user action', { userId: 'u-1', action: 'create' });
		log.warn('rate limit near', { remaining: 2 });
		log.error({ message: 'request failed', code: 'E_FAIL' }, { route: '/api' });

		expect(spy.mock.calls.map(([entry]) => JSON.parse(entry))).toEqual([
			{
				userId: 'u-1',
				action: 'create',
				severity: 'INFO',
				message: 'user action',
			},
			{
				remaining: 2,
				severity: 'WARNING',
				message: 'rate limit near',
			},
			{
				route: '/api',
				severity: 'ERROR',
				message: 'request failed',
				code: 'E_FAIL',
			},
		]);
	});

	it('isolates context between concurrent withContext calls', async () => {
		const logger = createLogger();

		await Promise.all([
			logger.withContext({ requestId: 'first' }, async () => {
				await Promise.resolve();
				logger.addContext({ userId: 'anon' });
				logger.info('First');
			}),
			logger.withContext({ requestId: 'second' }, async () => {
				logger.info('Second');
			}),
		]);

		const entries = spy.mock.calls.map(([entry]) => JSON.parse(entry));
		expect(entries).toContainEqual({
			requestId: 'first',
			userId: 'anon',
			severity: 'INFO',
			message: 'First',
		});
		expect(entries).toContainEqual({
			requestId: 'second',
			severity: 'INFO',
			message: 'Second',
		});
	});

	it('extracts GCP trace fields when GOOGLE_CLOUD_PROJECT is set', () => {
		expect(
			extractTraceContext({
				traceparent: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
			}),
		).toEqual({});

		vi.stubEnv('GOOGLE_CLOUD_PROJECT', 'my-project');

		expect(
			extractTraceContext(
				new Headers({
					traceparent:
						'00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
				}),
			),
		).toEqual({
			'logging.googleapis.com/trace':
				'projects/my-project/traces/0af7651916cd43dd8448eb211c80319c',
			'logging.googleapis.com/spanId': 'b7ad6b7169203331',
			'logging.googleapis.com/trace_sampled': true,
		});

		expect(
			extractTraceContext({
				'x-cloud-trace-context': '105445aa7843bc8bf206b12000100000/1;o=0',
			}),
		).toEqual({
			'logging.googleapis.com/trace':
				'projects/my-project/traces/105445aa7843bc8bf206b12000100000',
			'logging.googleapis.com/spanId': '0000000000000001',
			'logging.googleapis.com/trace_sampled': false,
		});

		expect(
			extractTraceContext({
				'x-cloud-trace-context': '105445AA7843BC8BF206B12000100000/1;o=1',
			}),
		).toEqual({
			'logging.googleapis.com/trace':
				'projects/my-project/traces/105445aa7843bc8bf206b12000100000',
			'logging.googleapis.com/spanId': '0000000000000001',
			'logging.googleapis.com/trace_sampled': true,
		});

		expect(
			extractTraceContext({
				'x-cloud-trace-context': '00000000000000000000000000000000/1;o=1',
			}),
		).toEqual({});

		expect(
			extractTraceContext({
				traceparent: 'invalid-header',
			}),
		).toEqual({});
	});

	it('serializes Error instances in context and object messages', () => {
		const contextErr = new TypeError('bad input');
		const messageErr = new Error('boom');

		log.error('request failed', { err: contextErr });
		log.error({ message: 'handler crashed', cause: messageErr });

		const [first, second] = spy.mock.calls.map(([entry]) => JSON.parse(entry));
		expect(first).toEqual({
			err: {
				name: 'TypeError',
				message: 'bad input',
				stack: contextErr.stack,
			},
			severity: 'ERROR',
			message: 'request failed',
		});
		expect(second).toEqual({
			severity: 'ERROR',
			message: 'handler crashed',
			cause: {
				name: 'Error',
				message: 'boom',
				stack: messageErr.stack,
			},
		});
	});

	it('uses a stateless no-op store when AsyncLocalStorage is unavailable', () => {
		const getBuiltinSpy = vi
			.spyOn(process, 'getBuiltinModule')
			.mockReturnValue(undefined);
		try {
			const fallbackLogger = createLogger();
			fallbackLogger.addContext({ leaked: true });
			const result = fallbackLogger.withContext({ requestId: 'r-1' }, () => {
				fallbackLogger.info('inside callback');
				return 'ok';
			});
			fallbackLogger.info('after callback');

			expect(result).toBe('ok');
			expect(spy.mock.calls.map(([entry]) => JSON.parse(entry))).toEqual([
				{ severity: 'INFO', message: 'inside callback' },
				{ severity: 'INFO', message: 'after callback' },
			]);
		} finally {
			getBuiltinSpy.mockRestore();
		}
	});

	it('attaches trace fields inside withTraceContext', () => {
		vi.stubEnv('GOOGLE_CLOUD_PROJECT', 'my-project');

		withTraceContext(
			new Headers({
				traceparent: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
			}),
			() => {
				log.info('traced event', { step: 'handler' });
			},
		);

		expect(JSON.parse(spy.mock.calls[0][0])).toEqual({
			'logging.googleapis.com/trace':
				'projects/my-project/traces/0af7651916cd43dd8448eb211c80319c',
			'logging.googleapis.com/spanId': 'b7ad6b7169203331',
			'logging.googleapis.com/trace_sampled': true,
			step: 'handler',
			severity: 'INFO',
			message: 'traced event',
		});
	});
});
