import type { AbstractIntlMessages } from "~/lib/i18n/config";

////////////////////////////////////////////////////////////////////////////////

/**
 * Looks up a dot-separated key path inside a nested message catalog, returning
 * undefined if any segment is missing.
 */
export function getNestedMessage(messages: AbstractIntlMessages, path: string) {
	if (!messages || !path) return undefined;
	return path.split(".").reduce((acc: any, part) => acc && acc[part], messages);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Finds the closing `}` that balances an opening brace before `startIndex`,
 * accounting for nested braces and returning -1 if unbalanced.
 */
export function findClosingBrace(text: string, startIndex: number): number {
	let balance = 1;
	for (let i = startIndex; i < text.length; i++) {
		const code = text.charCodeAt(i);
		if (code === 123) balance++;
		else if (code === 125) balance--;

		if (balance === 0) return i;
	}
	return -1;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Parses ICU plural/select option blocks (`key {message}`) into a key-to-body
 * map, preserving nested braces inside each option body.
 */
function parseICUOptions(text: string): Record<string, string> {
	const options: Record<string, string> = {};
	const keyRe = /\s*([^\s{}]+)\s*/y;
	let i = 0;

	while (i < text.length) {
		keyRe.lastIndex = i;
		const match = keyRe.exec(text);
		if (!match) break;

		const key = match[1];
		i = keyRe.lastIndex;
		if (text.charCodeAt(i) !== 123) {
			i++;
			continue;
		}

		const closeIndex = findClosingBrace(text, i + 1);
		if (closeIndex === -1) break;
		options[key] = text.slice(i + 1, closeIndex);
		i = closeIndex + 1;
	}

	return options;
}

////////////////////////////////////////////////////////////////////////////////

const numberFormatCache = new Map<string, Intl.NumberFormat>();

/**
 * Returns a cached `Intl.NumberFormat` instance for the given locale.
 */
function getNumberFormatter(locale: string) {
	let formatter = numberFormatCache.get(locale);
	if (!formatter) {
		formatter = new Intl.NumberFormat(locale);
		numberFormatCache.set(locale, formatter);
	}
	return formatter;
}

////////////////////////////////////////////////////////////////////////////////

const dateTimeFormatCache = new Map<string, Intl.DateTimeFormat>();

/**
 * Returns a cached `Intl.DateTimeFormat` instance keyed by locale and options.
 */
function getDateTimeFormatter(
	locale: string,
	options?: Intl.DateTimeFormatOptions,
) {
	const key = `${locale}-${JSON.stringify(options)}`;
	let formatter = dateTimeFormatCache.get(key);
	if (!formatter) {
		formatter = new Intl.DateTimeFormat(locale, options);
		dateTimeFormatCache.set(key, formatter);
	}
	return formatter;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Replaces top-level `#` placeholders with the formatted plural value,
 * skipping any nested `{...}` ICU blocks so inner expressions stay intact.
 */
function replacePluralHash(text: string, formattedNum: string): string {
	let out = "";
	let depth = 0;

	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		if (ch === "{") {
			depth++;
			out += ch;
		} else if (ch === "}") {
			if (depth > 0) depth--;
			out += ch;
		} else if (ch === "#" && depth === 0) {
			out += formattedNum;
		} else {
			out += ch;
		}
	}

	return out;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Callbacks supplied to `processICU` to convert plain placeholder values and
 * recursively format nested ICU branches.
 */
export interface ICUFormatHandlers<T> {
	handleValue(value: unknown): T;
	recurse(raw: string, values: Record<string, unknown> | undefined): T;
}

/**
 * Evaluates ICU placeholders (`plural`, `selectordinal`, `select`, `number`,
 * `date`, `time`, and simple interpolation) and returns the formatted segments.
 */
export function processICU<T>(
	message: string,
	values: Record<string, unknown> | undefined,
	locale: string,
	handlers: ICUFormatHandlers<T>,
): (string | T)[] {
	const result: (string | T)[] = [];
	let i = 0;

	while (i < message.length) {
		const code = message.charCodeAt(i);

		if (code === 123) {
			const closeIndex = findClosingBrace(message, i + 1);
			if (closeIndex === -1) {
				result.push("{");
				i++;
				continue;
			}

			const content = message.slice(i + 1, closeIndex);
			const firstComma = content.indexOf(",");
			let key = content;
			let type = "";
			let rest = "";

			if (firstComma !== -1) {
				key = content.slice(0, firstComma).trim();
				const restContent = content.slice(firstComma + 1).trim();

				const secondComma = restContent.indexOf(",");
				if (secondComma !== -1) {
					type = restContent.slice(0, secondComma).trim();
					rest = restContent.slice(secondComma + 1).trim();
				} else {
					type = restContent;
				}
			}

			const value = values?.[key];

			if (type === "plural" || type === "selectordinal") {
				const offsetMatch = rest.match(/^\s*offset:\s*(\d+)/);
				const offset = offsetMatch ? parseInt(offsetMatch[1], 10) : 0;
				const rawNum = typeof value === "number" ? value : 0;
				const numValue = rawNum - offset;
				const cleanRest = offsetMatch
					? rest.slice(offsetMatch[0].length)
					: rest;
				const options = parseICUOptions(cleanRest);

				const pluralType = type === "selectordinal" ? "ordinal" : "cardinal";
				let rule = "other";
				try {
					rule = new Intl.PluralRules(locale, { type: pluralType }).select(
						numValue,
					);
				} catch {
					// Fall back to the default branch.
				}

				const selectedRaw =
					options[`=${rawNum}`] ?? options[rule] ?? options.other ?? "";

				const formattedNum = getNumberFormatter(locale).format(numValue);
				const resolvedRaw = replacePluralHash(selectedRaw, formattedNum);

				result.push(handlers.recurse(resolvedRaw, values));
			} else if (type === "select") {
				const options = parseICUOptions(rest);
				const selectedRaw = options[String(value)] ?? options.other ?? "";
				result.push(handlers.recurse(selectedRaw, values));
			} else if (type === "number") {
				result.push(getNumberFormatter(locale).format(Number(value || 0)));
			} else if (type === "date" || type === "time") {
				const formatter = getDateTimeFormatter(locale, {
					dateStyle: type === "date" ? "medium" : undefined,
					timeStyle: type === "time" ? "medium" : undefined,
				});
				result.push(
					formatter.format(new Date((value as string | number | Date) || 0)),
				);
			} else {
				result.push(handlers.handleValue(value));
			}

			i = closeIndex + 1;
			continue;
		}

		result.push(message[i]);
		i++;
	}

	return result;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Formats an ICU message string into plain text for the given locale.
 */
export function formatMessage(
	message: string,
	values: Record<string, unknown> | undefined,
	locale: string,
) {
	if (!message) return "";

	const handlers: ICUFormatHandlers<string> = {
		handleValue: (value) => String(value !== undefined ? value : ""),
		recurse: (raw, vals) => formatMessage(raw, vals, locale),
	};

	return processICU(message, values, locale, handlers).join("");
}
