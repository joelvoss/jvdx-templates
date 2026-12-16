import { getRouteApi, Link } from "@tanstack/react-router";

import { clsx } from "~/lib/clsx";
import { useTranslations } from "~/shared/i18n";

////////////////////////////////////////////////////////////////////////////////

const Route = getRouteApi("/{-$locale}/books/");

const SORT_OPTIONS = [
	{ value: undefined, labelKey: "default" },
	{ value: "title", labelKey: "title" },
	{ value: "author", labelKey: "author" },
	{ value: "year", labelKey: "year" },
] as const;

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders sort filter links synced to the books route `sort` search param.
 */
export function BookListSort() {
	const t = useTranslations("routes.books.sort");
	const { sort } = Route.useSearch();

	return (
		<div className="mb-6 flex flex-wrap items-center gap-2">
			<span className="me-1 text-sm font-medium text-on-surface-variant">
				{t("label")}
			</span>
			{SORT_OPTIONS.map((option) => {
				const isSelected = sort === option.value;
				return (
					<Link
						key={option.labelKey}
						to="/{-$locale}/books"
						preload={false}
						search={{ sort: option.value }}
						aria-current={isSelected ? "true" : undefined}
						className={clsx(
							"inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary pointer-coarse:min-h-11 pointer-coarse:px-4 pointer-coarse:py-2.5",
							isSelected
								? "border-transparent bg-primary-container text-on-primary-container"
								: "border-outline-variant bg-surface text-on-surface-variant hover:border-outline hover:bg-surface-container/60 hover:text-on-surface",
						)}
					>
						{isSelected ? (
							<svg className="size-4 shrink-0" aria-hidden="true">
								<use href="#check" />
							</svg>
						) : null}
						<span>{t(option.labelKey)}</span>
					</Link>
				);
			})}
		</div>
	);
}
