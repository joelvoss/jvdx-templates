import * as v from "valibot";

////////////////////////////////////////////////////////////////////////////////

/**
 * Validates `FormData` against a Valibot schema after trimming string fields
 * and optionally dropping empty values, throwing flattened issues on failure.
 */
export function validateFormData<
	const TSchema extends v.BaseSchema<unknown, unknown, v.BaseIssue<unknown>>,
>(
	schema: TSchema,
	fd: FormData,
	opts: { keepEmpty: boolean },
): v.InferOutput<TSchema> {
	const result = v.safeParse(schema, parseFormData(fd, opts));
	if (result.success) return result.output;
	throw { issues: v.flatten<TSchema>(result.issues) };
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Normalizes a server mutation error into Valibot's flattened issues shape,
 * preserving serialized validation issues or wrapping plain errors as root.
 */
export function toMutationError<
	const TSchema extends v.BaseSchema<unknown, unknown, v.BaseIssue<unknown>>,
>(_schema: TSchema, error: unknown): { issues: v.FlatErrors<TSchema> } {
	const issues = parseSchemaIssues<TSchema>(error);
	if (issues) return { issues };
	return { issues: { root: [getErrorMessage(error)] } };
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Extracts trimmed string entries from `FormData`, omitting blank fields unless
 * `keepEmpty` is true so update forms can explicitly clear optional fields.
 */
function parseFormData(
	fd: FormData,
	opts: { keepEmpty: boolean },
): Record<string, string> {
	const data: Record<string, string> = {};
	for (const [key, value] of fd) {
		if (typeof value !== "string") continue;
		const trimmed = value.trim();
		if (trimmed !== "" || opts.keepEmpty) data[key] = trimmed;
	}
	return data;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Parses a JSON-encoded Valibot issue array from an error message and flattens
 * it for form display, returning null for any non-Valibot error.
 */
function parseSchemaIssues<
	const TSchema extends v.BaseSchema<unknown, unknown, v.BaseIssue<unknown>>,
>(error: unknown) {
	try {
		const parsed: unknown = JSON.parse(getErrorMessage(error));
		if (
			!Array.isArray(parsed) ||
			parsed.length === 0 ||
			!parsed.every(
				(issue) =>
					typeof issue === "object" &&
					issue !== null &&
					"message" in issue &&
					typeof issue.message === "string",
			)
		) {
			return null;
		}
		return v.flatten<TSchema>(
			parsed as [v.BaseIssue<unknown>, ...v.BaseIssue<unknown>[]],
		);
	} catch {
		return null;
	}
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Returns a human-readable string message from an unknown thrown value.
 */
function getErrorMessage(error: unknown) {
	return error instanceof Error ? error.message : String(error);
}
