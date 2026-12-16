import * as v from 'valibot';

import { HTTPException } from '~/lib/http-exception';

////////////////////////////////////////////////////////////////////////////////

/**
 * Validates a value against a Valibot schema and throws a 400 `HTTPException`
 * when validation fails.
 */
export function validate<T>(
	schema: v.BaseSchema<unknown, T, v.BaseIssue<unknown>>,
	value: unknown,
): T {
	let result = v.safeParse(schema, value);
	if (result.success) return result.output;

	let { root, nested } = v.flatten(result.issues);
	let messages =
		root ??
		Object.values(nested ?? {})
			.flat()
			.filter(Boolean);
	let message = messages.join(', ') || 'Invalid request body';
	throw new HTTPException(400, { code: 'VALIDATION_ERROR', message });
}
