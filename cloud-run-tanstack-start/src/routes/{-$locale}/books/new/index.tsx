import { createFileRoute, Link } from "@tanstack/react-router";

import { translations, useTranslations } from "~/shared/i18n";

import { NewBook } from "./-components/new-book";

////////////////////////////////////////////////////////////////////////////////

export const Route = createFileRoute("/{-$locale}/books/new/")({
	component: RouteComponent,
	head: (ctx) => {
		const { i18n } = ctx.match.context;
		const t = translations(i18n.messages, i18n.locale, "head");
		return {
			meta: [{ title: t("title.newBook") }],
		};
	},
});

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the new-book creation page with a back link to the catalog.
 */
function RouteComponent() {
	const t = useTranslations("routes.books");

	return (
		<div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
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

			<h1 className="mb-6 text-2xl font-semibold tracking-tight text-balance text-on-surface sm:text-3xl">
				{t("addNewBook")}
			</h1>

			<NewBook />
		</div>
	);
}
