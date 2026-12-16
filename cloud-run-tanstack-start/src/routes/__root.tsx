/// <reference types="vite/client" />

import type { QueryClient } from "@tanstack/react-query";
import {
	Outlet,
	HeadContent,
	Scripts,
	createRootRouteWithContext,
} from "@tanstack/react-router";
import { useContext } from "react";

import { getDirFromLocale } from "~/lib/i18n";
import { I18nContext, I18nScript, translations } from "~/shared/i18n";
import { SvgSprite } from "~/shared/svg-sprite";
import { getTheme } from "~/shared/theme-toggle";
import { ToastRegion } from "~/shared/toast";
import type { AppMessages } from "~/translations";

import globalCss from "~/global.css?url";

////////////////////////////////////////////////////////////////////////////////

interface RouterContext {
	queryClient: QueryClient;
	i18n: {
		locale: string;
		messages: AppMessages;
	};
}

export const Route = createRootRouteWithContext<RouterContext>()({
	head: (ctx) => {
		const { i18n } = ctx.match.context;
		const t = translations(i18n.messages, i18n.locale, "head");
		const title = t("title.root");
		const description = t("description");
		const siteUrl = "https://example.com";
		const socialImage = `${siteUrl}/og-image.png`;

		return {
			meta: [
				{ charSet: "utf-8" },
				{
					name: "viewport",
					content: "width=device-width, initial-scale=1",
				},
				{ title },
				{ name: "description", content: description },
				{ name: "author", content: "<CHANGE_ME>" },
				{ property: "og:title", content: title },
				{ property: "og:description", content: description },
				{ property: "og:type", content: "website" },
				{ property: "og:image", content: socialImage },
				{ property: "og:url", content: siteUrl },
				{ name: "twitter:card", content: "summary_large_image" },
				{ name: "twitter:title", content: title },
				{ name: "twitter:description", content: description },
				{ name: "twitter:image", content: socialImage },
			],
			links: [
				{ rel: "stylesheet", href: globalCss },
				{ rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
				{ rel: "icon", sizes: "32x32", href: "/favicon.ico" },
			],
		};
	},
	component: RootComponent,
});

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the document shell, active route outlet, and runtime scripts.
 */
function RootComponent() {
	const context = useContext(I18nContext);
	if (!context) {
		throw new Error("RootComponent must be used within an I18nProvider");
	}

	const { locale } = context;
	const dir = getDirFromLocale(locale);
	const theme = getTheme();

	return (
		<html lang={locale} dir={dir} data-theme={theme ?? undefined}>
			<head>
				<HeadContent />
			</head>
			<body>
				<div className="contents">
					<Outlet />
				</div>
				<ToastRegion />
				<SvgSprite />
				<I18nScript />
				<Scripts />
			</body>
		</html>
	);
}
