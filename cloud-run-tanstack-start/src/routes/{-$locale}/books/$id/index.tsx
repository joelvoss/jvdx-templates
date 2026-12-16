import { createFileRoute, Link } from "@tanstack/react-router";
import { Suspense } from "react";
import * as v from "valibot";

import { ErrorBoundary } from "~/shared/error-boundary";
import { translations, useTranslations } from "~/shared/i18n";

import { Book, BookError, BookSkeleton } from "./-components/book";
import { BookDeleteDialog } from "./-components/book-delete-dialog";

////////////////////////////////////////////////////////////////////////////////

const BookDetailsSearchSchema = v.object({
	modal: v.optional(v.picklist(["delete"])),
});

export const Route = createFileRoute("/{-$locale}/books/$id/")({
	component: RouteComponent,
	// NOTE(joel): Validate 'search' params (which also types it for us).
	validateSearch: BookDetailsSearchSchema,
	head: (ctx) => {
		const { i18n } = ctx.match.context;
		const t = translations(i18n.messages, i18n.locale, "head");
		return {
			meta: [{ title: t("title.bookDetails") }],
		};
	},
});

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the book detail page, back link, and delete confirmation dialog.
 */
function RouteComponent() {
	const t = useTranslations("routes.books");

	return (
		<>
			<div className="mb-6">
				<Link
					to="/{-$locale}/books"
					className="-ms-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface pointer-coarse:min-h-11 pointer-coarse:px-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
				>
					<svg className="size-4 shrink-0 rtl:rotate-180" aria-hidden="true">
						<use href="#arrow-left" />
					</svg>
					<span>{t("backToBooks").replace(/^←\s*/, "")}</span>
				</Link>
			</div>

			<ErrorBoundary fallback={BookError}>
				<Suspense fallback={<BookSkeleton />}>
					<Book />
					<BookDeleteDialog />
				</Suspense>
			</ErrorBoundary>
		</>
	);
}
