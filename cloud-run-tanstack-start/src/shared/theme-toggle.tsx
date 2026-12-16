import { useSyncExternalStore } from "react";

import { getCookie, serializeCookie, themeCookieName } from "~/lib/cookies";
import { useTranslations } from "~/shared/i18n";

////////////////////////////////////////////////////////////////////////////////

const THEMES = {
	light: "light",
	dark: "dark",
} as const;

type Theme = (typeof THEMES)[keyof typeof THEMES];

const DARK_MEDIA_QUERY = `(prefers-color-scheme: ${THEMES.dark})`;
const THEME_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 1 year
const listeners = new Set<() => void>();

////////////////////////////////////////////////////////////////////////////////

/**
 * Normalizes a raw theme string to a valid theme value or `null`.
 */
function parseTheme(value: string | null | undefined): Theme | null {
	return value === THEMES.light || value === THEMES.dark ? value : null;
}

/**
 * Reads and validates the persisted theme cookie, returning `null` when unset
 * or invalid.
 */
export function getTheme(): Theme | null {
	return parseTheme(getCookie(themeCookieName));
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Subscribes `useSyncExternalStore` to theme toggles and OS color-scheme
 * changes.
 */
function subscribe(callback: () => void) {
	listeners.add(callback);
	const media = window.matchMedia(DARK_MEDIA_QUERY);
	media.addEventListener("change", callback);
	return () => {
		listeners.delete(callback);
		media.removeEventListener("change", callback);
	};
}

/**
 * Returns the active client theme from `data-theme`, falling back to the OS
 * color-scheme preference.
 */
function getSnapshot(): Theme {
	return (
		parseTheme(document.documentElement.dataset.theme) ??
		(window.matchMedia(DARK_MEDIA_QUERY).matches ? THEMES.dark : THEMES.light)
	);
}

/**
 * Returns the SSR theme snapshot from the theme cookie, defaulting to light.
 */
function getServerSnapshot(): Theme {
	return getTheme() ?? THEMES.light;
}

/**
 * Toggles the active theme, persists it in the theme cookie, and notifies
 * subscribed components.
 */
function toggleTheme() {
	const nextTheme = getSnapshot() === THEMES.dark ? THEMES.light : THEMES.dark;
	document.documentElement.dataset.theme = nextTheme;
	document.cookie = serializeCookie(themeCookieName, nextTheme, {
		maxAge: THEME_COOKIE_MAX_AGE_SECONDS,
	});
	for (const listener of listeners) listener();
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders an accessible pill button that toggles between light and dark themes
 * and persists the selection across reloads via a cookie.
 */
export function ThemeToggle() {
	const t = useTranslations("shared.navigation");
	const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

	const isDark = theme === THEMES.dark;
	const label = isDark ? t("theme.switchToLight") : t("theme.switchToDark");

	return (
		<button
			type="button"
			onClick={toggleTheme}
			aria-label={label}
			title={label}
			className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full border border-outline-variant bg-surface-container text-on-surface-variant transition-colors hover:bg-surface-high hover:text-on-surface pointer-coarse:size-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
		>
			<svg className="size-4" aria-hidden="true">
				<use href={isDark ? "#sun" : "#moon"} />
			</svg>
		</button>
	);
}
