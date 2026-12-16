import { ScriptOnce } from "@tanstack/react-router";
import { createContext, useContext, type ReactNode } from "react";

import { I18N_WINDOW_KEY, type AbstractIntlMessages } from "~/lib/i18n/config";

////////////////////////////////////////////////////////////////////////////////

type IntlContextValue = {
	locale: string;
	messages: AbstractIntlMessages;
	timeZone?: string;
};

////////////////////////////////////////////////////////////////////////////////

export const I18nContext = createContext<IntlContextValue | null>(null);

////////////////////////////////////////////////////////////////////////////////

/**
 * Provides the active locale, translation catalog, and optional time zone to
 * descendant components via `I18nContext`.
 */
export function I18nProvider({
	children,
	locale,
	messages,
	timeZone,
}: {
	children: ReactNode;
	locale: string;
	messages: AbstractIntlMessages;
	timeZone?: string;
}) {
	return (
		<I18nContext.Provider value={{ locale, messages, timeZone }}>
			{children}
		</I18nContext.Provider>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Serializes the active translation catalog into an inline script tag so the
 * client hydrates without making an extra request for messages.
 */
export function I18nScript() {
	const context = useContext(I18nContext);
	if (!context) {
		throw new Error("I18nScript must be used within an I18nProvider");
	}

	return (
		<ScriptOnce>
			{`window.${I18N_WINDOW_KEY} = ${serializeMessagesForScript(context.messages)};`}
		</ScriptOnce>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * JSON-encodes translation messages and escapes HTML- and line-breaking
 * characters so the output is safe inside an inline `<script>` tag.
 */
export function serializeMessagesForScript(messages: AbstractIntlMessages) {
	return JSON.stringify(messages)
		.replace(/</g, "\\u003c")
		.replace(/>/g, "\\u003e")
		.replace(/&/g, "\\u0026")
		.replace(/\u2028/g, "\\u2028")
		.replace(/\u2029/g, "\\u2029");
}
