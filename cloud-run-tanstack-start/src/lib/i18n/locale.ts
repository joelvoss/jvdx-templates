import { localeCookieName, readCookie } from "~/lib/cookies";
import {
	defaultLocale,
	type Locale,
	supportedLocales,
} from "~/lib/i18n/config";

////////////////////////////////////////////////////////////////////////////////

/**
 * Checks whether a locale string matches one of the configured app locales.
 */
export function isValidLocale(locale: string | undefined): locale is Locale {
	return supportedLocales.includes(locale as Locale);
}

////////////////////////////////////////////////////////////////////////////////

const ignoredPathsRegex = /^\/(?:api)(?:\/|$)/;

/**
 * Reports whether a pathname belongs to a non-localized prefix (such as
 * `/api`) that should bypass locale routing and URL rewriting.
 */
export function shouldIgnorePath(pathname: string): boolean {
	return ignoredPathsRegex.test(pathname);
}

////////////////////////////////////////////////////////////////////////////////

const extractRegExp = /^\/([a-z]{2})(?:\/|$)/;

/**
 * Extracts a leading non-default locale segment (such as `/de/...`) from a
 * pathname, returning null for the default locale or unsupported prefixes.
 */
export function extractLocaleFromPath(pathname: string): Locale | null {
	const locale = extractRegExp.exec(pathname)?.[1];
	return isValidLocale(locale) && locale !== defaultLocale ? locale : null;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Reads the persisted locale cookie from a raw `Cookie` header string.
 */
export function parseLocaleCookie(cookieString: string | null) {
	return readCookie(cookieString, localeCookieName);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Primary language subtags written right-to-left.
 * Source: https://en.wikipedia.org/wiki/List_of_bidi_languages
 */
const BIDI_RTL_LANGS = new Set<string>([
	"ae",
	"ar",
	"arc",
	"bcc",
	"bqi",
	"ckb",
	"dv",
	"fa",
	"glk",
	"he",
	"ku",
	"mzn",
	"nqo",
	"pnb",
	"prs",
	"ps",
	"sd",
	"ug",
	"ur",
	"yi",
]);

/**
 * Returns `"rtl"` or `"ltr"` by checking the locale's primary language subtag
 * against known right-to-left languages.
 */
export function getDirFromLocale(locale: string) {
	const lang = String(locale).trim().split(/[-_]/)[0]?.toLowerCase();
	return lang && BIDI_RTL_LANGS.has(lang) ? "rtl" : "ltr";
}
