import {
	createIsomorphicFn,
	createServerFn,
	createServerOnlyFn,
} from "@tanstack/react-start";
import { getCookie, getRequest } from "@tanstack/react-start/server";
import * as v from "valibot";

import { localeCookieName, serializeCookie } from "~/lib/cookies";
import { defaultLocale, I18N_WINDOW_KEY, type Locale } from "~/lib/i18n/config";
import {
	extractLocaleFromPath,
	isValidLocale,
	parseLocaleCookie,
	shouldIgnorePath,
} from "~/lib/i18n/locale";
import { type AppMessages, messages } from "~/translations";

////////////////////////////////////////////////////////////////////////////////

/**
 * Resolves the active locale from a pathname, falling back to the locale
 * cookie for non-localized paths such as `/api`.
 */
function resolveLocale(
	pathname: string,
	readFallbackLocale: () => string | null | undefined,
) {
	const locale = shouldIgnorePath(pathname)
		? (readFallbackLocale() ?? defaultLocale)
		: (extractLocaleFromPath(pathname) ?? defaultLocale);
	return { locale, isDefault: locale === defaultLocale };
}

/**
 * Returns the active locale and whether it is the default locale, reading the
 * request URL/cookies on the server and `window.location`/`document.cookie` on
 * the client.
 */
export const getCurrentLocale = createIsomorphicFn()
	.server(() => {
		const url = new URL(getRequest().url);
		return resolveLocale(url.pathname, () => getCookie(localeCookieName));
	})
	.client(() =>
		resolveLocale(window.location.pathname, () =>
			parseLocaleCookie(document.cookie),
		),
	);

////////////////////////////////////////////////////////////////////////////////

const GetMessagesSchema = v.object({
	locale: v.pipe(
		v.string(),
		v.check((locale: string) => isValidLocale(locale), "Invalid locale"),
	),
});

/**
 * Server function that loads the translation catalog for a validated locale,
 * falling back to the default locale if unavailable.
 */
export const getMessagesFn = createServerFn({ method: "GET" })
	.validator(GetMessagesSchema)
	.handler(
		({ data }) => messages[data.locale as Locale] ?? messages[defaultLocale],
	);

////////////////////////////////////////////////////////////////////////////////

/**
 * Returns the translation catalog for the given locale, reusing the inline
 * hydration payload on `window` in the browser to avoid an extra round trip.
 */
export const getCurrentMessages = createIsomorphicFn()
	.server(async (locale) => {
		return getMessagesFn({ data: { locale } });
	})
	.client(async (locale) => {
		if (I18N_WINDOW_KEY in window && window[I18N_WINDOW_KEY]) {
			return window[I18N_WINDOW_KEY] as AppMessages;
		}

		return getMessagesFn({ data: { locale } });
	});

////////////////////////////////////////////////////////////////////////////////

/**
 * Inspects an incoming server request to redirect non-canonical locale paths
 * (such as `/en/...` or `/de/api/...`) and sync the locale cookie when needed.
 */
export const i18nMiddleware = createServerOnlyFn((request: Request) => {
	const url = new URL(request.url);
	const pathname = url.pathname;

	if (shouldIgnorePath(pathname)) return {};

	if (
		pathname.startsWith(`/${defaultLocale}/`) ||
		pathname === `/${defaultLocale}`
	) {
		url.pathname = pathname.replace(`/${defaultLocale}`, "") || "/";
		return { redirect: Response.redirect(url.toString(), 301) };
	}

	const urlLocale = extractLocaleFromPath(pathname);
	if (urlLocale) {
		const strippedPath = pathname.replace(`/${urlLocale}`, "") || "/";
		if (shouldIgnorePath(strippedPath)) {
			url.pathname = strippedPath;
			return { redirect: Response.redirect(url.toString(), 301) };
		}

		const cookieLocale = parseLocaleCookie(request.headers.get("cookie"));
		if (urlLocale !== cookieLocale) {
			return {
				setCookie: serializeCookie(localeCookieName, urlLocale, {
					httpOnly: true,
				}),
			};
		}
	}

	return {};
});
