import { useRouterState } from "@tanstack/react-router";

import { clsx } from "~/lib/clsx";
import { getCurrentLocale, shouldIgnorePath, type Locale } from "~/lib/i18n";
import { useTranslations } from "~/shared/i18n";
import { defaultLocale, supportedLocales } from "~/translations";

////////////////////////////////////////////////////////////////////////////////

const LOCALE_PREFIX_RE = new RegExp(
	`^/(?:${supportedLocales.join("|")})(?=/|$)`,
);

/**
 * Renders locale switch links for the current URL, triggering a full page
 * load so server middleware updates the locale cookie and document language.
 */
export function LanguageSwitcher() {
	const t = useTranslations("shared.navigation");
	const { locale } = getCurrentLocale();
	const location = useRouterState({ select: (s) => s.location });

	// Use a fixed origin so URL parsing works identically during SSR.
	const currentUrl = new URL(location.publicHref || "/", "http://localhost");
	const basePathname = stripAnyLocalePrefix(currentUrl.pathname);

	if (shouldIgnorePath(basePathname)) {
		return null;
	}

	return (
		<div
			className="inline-flex items-center rounded-full border border-outline-variant bg-surface-container p-0.5"
			role="group"
			aria-label={t("language.label")}
		>
			{supportedLocales.map((targetLocale) => (
				<a
					key={targetLocale}
					href={addLocalePrefix(basePathname, targetLocale, currentUrl)}
					aria-current={targetLocale === locale ? "page" : undefined}
					className={clsx(
						"rounded-full px-2.5 py-1 text-xs font-medium tracking-wide transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
						targetLocale === locale
							? "bg-primary text-on-primary shadow-xs"
							: "text-on-surface-variant hover:bg-surface-high hover:text-on-surface",
					)}
				>
					{t(`language.${targetLocale}`)}
				</a>
			))}
		</div>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Removes any leading supported locale prefix from a pathname.
 */
function stripAnyLocalePrefix(pathname: string) {
	return pathname.replace(LOCALE_PREFIX_RE, "") || "/";
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Builds the relative href for switching to `locale` while preserving the
 * current query string and hash fragment.
 */
function addLocalePrefix(pathname: string, locale: Locale, currentUrl: URL) {
	const localizedPath =
		locale === defaultLocale
			? pathname
			: pathname === "/"
				? `/${locale}`
				: `/${locale}${pathname}`;
	return `${localizedPath}${currentUrl.search}${currentUrl.hash}`;
}
