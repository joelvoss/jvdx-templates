import { createFileRoute, Link } from "@tanstack/react-router";
import { Suspense } from "react";

import { booksQueryOptions } from "~/features/books/client";
import { GetBooksSchema } from "~/features/books/schema";
import { ErrorBoundary } from "~/shared/error-boundary";
import { translations, useTranslations } from "~/shared/i18n";

import {
	BookListError,
	BookListSkeleton,
	BooksList,
} from "./-components/booklist";
import { BookListSort } from "./-components/booklist-sort";

////////////////////////////////////////////////////////////////////////////////

export const Route = createFileRoute("/{-$locale}/books/")({
	component: RouteComponent,
	// Validate 'search' params (which also types it for us).
	validateSearch: GetBooksSchema,
	// Surface 'search' params as loader 'deps'.
	loaderDeps: ({ search }) => ({ sort: search.sort }),
	// Prefetch books based on 'search' params.
	loader: ({ context, deps }) => {
		void context.queryClient.prefetchQuery(
			booksQueryOptions({ sort: deps.sort }),
		);
	},
	head: (ctx) => {
		const { i18n } = ctx.match.context;
		const t = translations(i18n.messages, i18n.locale, "head");
		return {
			meta: [{ title: t("title.books") }],
		};
	},
});

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the books catalog page with sort controls and suspense boundary.
 */
function RouteComponent() {
	const t = useTranslations("routes.books");
	const { sort } = Route.useSearch();

	return (
		<div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
			<div className="mb-6 flex flex-wrap items-center justify-between gap-4">
				<h1 className="text-3xl font-semibold tracking-tight text-balance text-on-surface">
					{t("title")}
				</h1>
				<Link
					to="/{-$locale}/books/new"
					className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
				>
					<svg className="size-4 shrink-0" aria-hidden="true">
						<use href="#plus" />
					</svg>
					<span>{t("addNewBook")}</span>
				</Link>
			</div>

			<BookListSort />

			<ErrorBoundary fallback={BookListError} getResetKey={() => sort}>
				<Suspense fallback={<BookListSkeleton />}>
					<BooksList />
				</Suspense>
			</ErrorBoundary>
		</div>
	);
}
