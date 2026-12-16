import {
	MutationCache,
	QueryClient,
	type QueryKey,
} from "@tanstack/react-query";
import {
	createRouter,
	type NavigateOptions,
	type ToOptions,
} from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { RouterProvider as RACRouteProvider } from "react-aria-components";

import {
	deLocalizeUrl,
	getCurrentLocale,
	getCurrentMessages,
	localizeUrl,
} from "~/lib/i18n";
import { routeTree } from "~/routeTree.gen";
import { ErrorComponent } from "~/shared/error";
import { I18nProvider } from "~/shared/i18n";
import { NotFoundComponent } from "~/shared/not-found";

////////////////////////////////////////////////////////////////////////////////

/**
 * Creates the application router with React Query, React Aria, and i18n
 * providers configured for both server rendering and browser hydration.
 */
export async function getRouter() {
	const queryClient = new QueryClient({
		defaultOptions: {
			queries: {
				refetchOnWindowFocus: false,
			},
		},
		mutationCache: new MutationCache({
			// Wait for every query key declared in `mutation.meta.invalidates` to
			// refetch before settling the mutation.
			onSuccess: (_data, _variables, _context, mutation) =>
				Promise.all(
					(mutation.meta?.invalidates ?? []).map((queryKey) =>
						queryClient.invalidateQueries(
							{ queryKey, refetchType: "all" },
							{ cancelRefetch: false },
						),
					),
				),
		}),
	});

	const { locale } = getCurrentLocale();
	const messages = await getCurrentMessages(locale);

	const router = createRouter({
		routeTree,
		context: {
			queryClient,
			i18n: { locale, messages },
		},
		defaultPreload: "intent",
		scrollRestoration: true,
		notFoundMode: "root",
		defaultErrorComponent: ErrorComponent,
		defaultNotFoundComponent: NotFoundComponent,
		rewrite: {
			input: ({ url }) => deLocalizeUrl(url),
			output: ({ url }) => localizeUrl(url),
		},
	});

	// Wrap with React Aria and i18n before SSR Query integration so hydrated
	// components have access to locale messages (inline script injected in
	// `routes/__root.tsx`).
	router.options.Wrap = ({ children }) => (
		<RACRouteProvider
			navigate={(href, routerOpts) =>
				router.navigate({ ...href, ...routerOpts })
			}
			useHref={(href) => router.buildLocation(href).href}
		>
			<I18nProvider
				locale={locale}
				messages={messages}
				timeZone={Intl.DateTimeFormat().resolvedOptions().timeZone}
			>
				{children}
			</I18nProvider>
		</RACRouteProvider>
	);

	setupRouterSsrQueryIntegration({
		router,
		queryClient,
	});

	return router;
}

////////////////////////////////////////////////////////////////////////////////

declare module "react-aria-components" {
	interface RouterConfig {
		href: ToOptions;
		routerOptions: Omit<NavigateOptions, keyof ToOptions>;
	}
}

declare module "@tanstack/react-query" {
	interface Register {
		mutationMeta: {
			invalidates?: Array<QueryKey>;
		};
	}
}
