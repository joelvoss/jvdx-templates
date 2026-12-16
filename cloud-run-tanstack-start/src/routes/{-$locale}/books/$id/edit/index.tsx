import { createFileRoute, Link } from "@tanstack/react-router";
import { Suspense } from "react";

import { ErrorBoundary } from "~/shared/error-boundary";
import { translations, useTranslations } from "~/shared/i18n";

import {
	EditBook,
	EditBookError,
	EditBookSkeleton,
} from "./-components/edit-book";

////////////////////////////////////////////////////////////////////////////////

export const Route = createFileRoute("/{-$locale}/books/$id/edit/")({
	component: RouteComponent,
	head: (ctx) => {
		const { i18n } = ctx.match.context;
		const t = translations(i18n.messages, i18n.locale, "head");
		return {
			meta: [{ title: t("title.editBook") }],
		};
	},
});

/**
 * Renders the book editing page with its suspense and error boundaries.
 */
function RouteComponent() {
	const { id } = Route.useParams();
	const t = useTranslations("routes.books");

	return (
		<>
			<div className="mb-6">
				<Link
					to="/{-$locale}/books/$id"
					params={{ id }}
					className="-ms-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface pointer-coarse:min-h-11 pointer-coarse:px-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
				>
					<svg className="size-4 shrink-0 rtl:rotate-180" aria-hidden="true">
						<use href="#arrow-left" />
					</svg>
					<span>{t("backToBook").replace(/^←\s*/, "")}</span>
				</Link>
			</div>
			<h1 className="mb-6 text-2xl font-semibold tracking-tight text-balance text-on-surface sm:text-3xl">
				{t("editPageTitle")}
			</h1>

			<ErrorBoundary fallback={EditBookError}>
				<Suspense fallback={<EditBookSkeleton />}>
					<EditBook />
				</Suspense>
			</ErrorBoundary>
		</>
	);
}
