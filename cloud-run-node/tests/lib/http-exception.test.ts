import { describe, expect, test } from 'vitest';

import { HTTPException } from '~/lib/http-exception';

describe('HTTPException', () => {
	test('creates an instance with default values', () => {
		let exception = new HTTPException();
		expect(exception.status).toBe(500);
		expect(exception.message).toBe('');
		expect(exception.code).toBeUndefined();
		expect(exception.res).toBeUndefined();
	});

	test('creates an instance with provided values', () => {
		let exception = new HTTPException(404, {
			message: 'Not Found',
			code: 'NOT_FOUND',
			res: new Response(null, { status: 404 }),
		});

		expect(exception.status).toBe(404);
		expect(exception.message).toBe('Not Found');
		expect(exception.code).toBe('NOT_FOUND');
		expect(exception.res).toBeInstanceOf(Response);
	});

	test('getResponse returns the provided response if it exists', () => {
		let response = new Response(null, { status: 404 });
		let exception = new HTTPException(404, { res: response });

		expect(exception.getResponse()).toBe(response);
	});

	test('getResponse creates a JSON response when none was provided', async () => {
		let exception = new HTTPException(404, {
			message: 'Not Found',
			code: 'NOT_FOUND',
		});

		let response = exception.getResponse();

		expect(response).toBeInstanceOf(Response);
		expect(response.status).toBe(404);
		expect(response.headers.get('content-type')).toBe(
			'application/json; charset=UTF-8',
		);
		expect(await response.json()).toEqual({
			message: 'Not Found',
			code: 'NOT_FOUND',
		});
	});
});
