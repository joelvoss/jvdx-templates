import { createFileRoute, Link } from "@tanstack/react-router";

import { useTranslations } from "~/shared/i18n";

////////////////////////////////////////////////////////////////////////////////

export const Route = createFileRoute("/{-$locale}/")({
	component: RouteComponent,
});

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the landing page with links to browse or add books.
 */
function RouteComponent() {
	const t = useTranslations("routes.home");

	return (
		<section className="relative isolate overflow-hidden">
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_55%_at_32%_28%,color-mix(in_oklch,var(--primary)_6%,transparent),transparent_70%),radial-gradient(45%_50%_at_70%_38%,color-mix(in_oklch,var(--amber)_6%,transparent),transparent_70%)]"
			/>
			<div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-24 lg:px-8">
				<h1 className="mx-auto max-w-3xl text-4xl font-semibold tracking-tight text-balance text-on-surface sm:text-5xl">
					{t("title")}
				</h1>
				<p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-pretty text-on-surface-variant sm:text-xl">
					{t("subtitle")}
				</p>
				<div className="mt-9 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
					<Link
						to="/{-$locale}/books"
						className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-base font-medium text-on-primary transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
					>
						{t("viewBooks")}
					</Link>
					<Link
						to="/{-$locale}/books/new"
						className="inline-flex items-center justify-center gap-2 rounded-full border border-outline-variant bg-surface px-6 py-3 text-base font-medium text-on-surface transition-colors hover:border-outline hover:bg-surface-container/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
					>
						<svg className="size-4 shrink-0" aria-hidden="true">
							<use href="#plus" />
						</svg>
						<span>{t("addNewBook")}</span>
					</Link>
				</div>
			</div>
		</section>
	);
}
