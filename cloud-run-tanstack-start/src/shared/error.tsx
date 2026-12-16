import {
	Link,
	rootRouteId,
	type ErrorComponentProps,
	useMatch,
} from "@tanstack/react-router";

import { useTranslations } from "~/shared/i18n";

////////////////////////////////////////////////////////////////////////////////

/**
 * Default router error page rendered within the normal route layout, offering
 * a homepage link at the root or history back navigation on nested routes.
 */
export function ErrorComponent(_props: ErrorComponentProps) {
	const t = useTranslations("shared.error");

	const isRoot = useMatch({
		strict: false,
		select: (state) => state.id === rootRouteId,
	});

	return (
		<div className="mx-auto max-w-xl px-4 py-16 sm:px-6 lg:px-8">
			<div className="rounded-2xl border border-outline-variant bg-surface p-8 text-center shadow-xs sm:p-10">
				<div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full bg-danger-container px-3.5 py-1 text-xs font-semibold tracking-wider text-on-danger-container">
					<svg className="size-4 shrink-0" aria-hidden="true">
						<use href="#alert-circle" />
					</svg>
					<span>{t("code")}</span>
				</div>
				<h1 className="mb-2 text-2xl font-semibold tracking-tight text-on-surface">
					{t("title")}
				</h1>
				<p className="mb-8 text-sm text-on-surface-variant">{t("message")}</p>
				<Link
					to="/{-$locale}"
					className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
					onClick={
						isRoot
							? undefined
							: (e) => {
									e.preventDefault();
									window.history.back();
								}
					}
				>
					{!isRoot ? (
						<svg className="size-4 shrink-0 rtl:rotate-180" aria-hidden="true">
							<use href="#arrow-left" />
						</svg>
					) : null}
					<span>{isRoot ? t("goHome") : t("goBack")}</span>
				</Link>
			</div>
		</div>
	);
}
