import { extractLocaleFromPath, shouldIgnorePath } from "~/lib/i18n/locale";
import { getCurrentLocale } from "~/lib/i18n/runtime";

////////////////////////////////////////////////////////////////////////////////

/**
 * Strips a leading non-default locale prefix from a URL pathname for internal
 * router matching, leaving ignored paths and default-locale URLs untouched.
 */
export function deLocalizeUrl(url: URL): URL {
	if (shouldIgnorePath(url.pathname)) return url;

	const locale = extractLocaleFromPath(url.pathname);
	if (locale) {
		const newUrl = new URL(url);
		newUrl.pathname = url.pathname.replace(`/${locale}`, "") || "/";
		return newUrl;
	}

	return url;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Prepends the active non-default locale segment to a URL pathname when
 * generating public hrefs, skipping ignored paths and the default locale.
 */
export function localizeUrl(url: URL): URL {
	if (shouldIgnorePath(url.pathname)) return url;

	const { locale, isDefault } = getCurrentLocale();
	if (isDefault) return url;

	const newUrl = new URL(url);
	newUrl.pathname = `/${locale}${url.pathname === "/" ? "" : url.pathname}`;
	return newUrl;
}
