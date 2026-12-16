import type { ReactNode } from "react";

import {
	type AbstractIntlMessages,
	formatMessage,
	getNestedMessage,
} from "~/lib/i18n";
import { formatRichMessage } from "~/shared/i18n/format";

////////////////////////////////////////////////////////////////////////////////

type TranslationValue = string | number | Date | ReactNode;
type TranslationValues = Record<string, TranslationValue>;
type RichTranslationValues = Record<
	string,
	((chunks: ReactNode) => ReactNode) | TranslationValue
>;
type MarkupTranslationValues = Record<
	string,
	((chunks: string) => string) | TranslationValue
>;

export type NamespacePaths<T> = {
	[K in keyof T & string]: T[K] extends Record<string, unknown>
		? K | `${K}.${NamespacePaths<T[K]>}`
		: never;
}[keyof T & string];

type MessagePaths<T> = {
	[K in keyof T & string]: T[K] extends string
		? K
		: T[K] extends Record<string, unknown>
			? `${K}.${MessagePaths<T[K]>}`
			: never;
}[keyof T & string];

type ValueAtPath<T, P extends string> = P extends `${infer Head}.${infer Rest}`
	? Head extends keyof T
		? ValueAtPath<T[Head], Rest>
		: never
	: P extends keyof T
		? T[P]
		: never;

export type ScopedMessageKeys<
	T,
	N extends string | undefined = undefined,
> = N extends string ? MessagePaths<ValueAtPath<T, N>> : MessagePaths<T>;

/**
 * Callable translation helper supporting plain text, React rich text (`rich`),
 * string markup (`markup`), and unformatted catalog access (`raw`).
 */
export interface Translations<K extends string = string> {
	(key: K, values?: TranslationValues): string;
	rich(key: K, values?: RichTranslationValues): ReactNode;
	markup(key: K, values?: MarkupTranslationValues): string;
	raw(key: K): any;
}

/**
 * Builds a locale-aware translation function scoped to an optional message
 * namespace, falling back to the qualified key path when a message is missing.
 */
export function translations<
	M extends AbstractIntlMessages = AbstractIntlMessages,
	N extends (string extends keyof M ? string : NamespacePaths<M>) | undefined =
		undefined,
>(
	messages: M,
	locale: string,
	namespace?: N,
): Translations<string extends keyof M ? string : ScopedMessageKeys<M, N>> {
	const namespaceMessages = namespace
		? getNestedMessage(messages, namespace)
		: messages;
	const prefix = namespace ? `${namespace}.` : "";

	// Looks up and formats a plain-text translation message.
	const tFn = ((key: string, values?: TranslationValues) => {
		const message = getNestedMessage(namespaceMessages, key);
		if (typeof message !== "string") {
			return message === undefined ? `${prefix}${key}` : String(message);
		}
		return formatMessage(message, values || {}, locale);
	}) as Translations;

	// Formats a rich message, falling back to its qualified key when missing.
	const formatRich = (key: string, values?: Record<string, unknown>) => {
		const message = getNestedMessage(namespaceMessages, key);
		if (typeof message !== "string") return `${prefix}${key}`;
		return formatRichMessage(message, values || {}, locale);
	};

	// Looks up and formats a message with React tag renderers.
	tFn.rich = (key: string, values?: RichTranslationValues) =>
		formatRich(key, values);

	// Looks up and formats a message into a flat markup string.
	tFn.markup = (key: string, values?: MarkupTranslationValues) => {
		const result = formatRich(key, values);
		return Array.isArray(result) ? result.join("") : String(result);
	};

	// Returns the raw catalog entry without interpolation or formatting.
	tFn.raw = (key: string) => getNestedMessage(namespaceMessages, key);

	return tFn;
}
