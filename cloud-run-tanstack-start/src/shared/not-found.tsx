import { Footer } from "~/shared/footer";
import { useTranslations } from "~/shared/i18n";
import { Navigation } from "~/shared/navigation";

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the standalone 404 page with navigation and footer chrome because
 * root-level not-found views render outside the localized layout route.
 */
export function NotFoundComponent() {
	const t = useTranslations("shared.notfound");

	return (
		<div className="flex min-h-screen flex-col bg-surface-dim text-on-surface">
			<Navigation />

			<main className="grow">
				<div className="mx-auto max-w-xl px-4 py-16 sm:px-6 lg:px-8">
					<div className="rounded-2xl border border-outline-variant bg-surface p-8 text-center shadow-xs sm:p-10">
						<div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full bg-amber-container px-3.5 py-1 text-xs font-semibold tracking-wider text-on-amber-container">
							<span>{t("code")}</span>
						</div>
						<h1 className="mb-6 text-2xl font-semibold tracking-tight text-on-surface">
							{t("title")}
						</h1>
						<button
							type="button"
							onClick={() => window.history.back()}
							className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
						>
							<svg
								className="size-4 shrink-0 rtl:rotate-180"
								aria-hidden="true"
							>
								<use href="#arrow-left" />
							</svg>
							<span>{t("goBack")}</span>
						</button>
					</div>
				</div>
			</main>

			<Footer />
		</div>
	);
}
