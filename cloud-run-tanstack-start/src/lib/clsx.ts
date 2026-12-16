export type ClassValue =
	| string
	| number
	| boolean
	| null
	| undefined
	| ClassArray
	| ClassObject;
type ClassArray = ClassValue[];
type ClassObject = { [key: string]: unknown };

////////////////////////////////////////////////////////////////////////////////

/**
 * Joins strings, numbers, nested arrays, and truthy object keys into a
 * space-delimited CSS class list.
 */
export function clsx(...args: ClassValue[]): string {
	return args.map(toVal).filter(Boolean).join(" ");
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Converts a single class value entry into its normalized class string.
 */
function toVal(input: ClassValue): string {
	if (!input) return "";
	if (typeof input === "string" || typeof input === "number") {
		return String(input);
	}
	if (Array.isArray(input)) return clsx(...input);
	if (typeof input === "object") {
		const keys = [];
		for (const key in input) {
			if (input[key]) keys.push(key);
		}
		return keys.join(" ");
	}
	return "";
}
