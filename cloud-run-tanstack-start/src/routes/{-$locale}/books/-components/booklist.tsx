import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";

import { booksQueryOptions } from "~/features/books/client";
import { ErrorComponentProps } from "~/shared/error-boundary";
import { useTranslations } from "~/shared/i18n";

////////////////////////////////////////////////////////////////////////////////

const Route = getRouteApi("/{-$locale}/books/");

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders placeholder cards while the book list query is suspended.
 */
export function BookListSkeleton() {
	return (
		<div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
			{Array.from({ length: 3 }).map((_, index) => (
				<div
					key={index}
					className="animate-pulse rounded-xl border border-outline-variant bg-surface p-5 sm:p-6"
				>
					<div className="mb-2.5 h-6 w-3/4 rounded-md bg-surface-high" />
					<div className="mb-3.5 h-4 w-1/2 rounded-md bg-surface-container" />
					<div className="mb-4 h-6 w-36 rounded-md bg-surface-container" />
					<div className="space-y-2">
						<div className="h-3.5 w-full rounded bg-surface-container" />
						<div className="h-3.5 w-full rounded bg-surface-container" />
						<div className="h-3.5 w-2/3 rounded bg-surface-container" />
					</div>
					<div className="mt-5 border-t border-outline-variant pt-3.5">
						<div className="h-3.5 w-28 rounded bg-surface-container" />
					</div>
				</div>
			))}
		</div>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the empty state with a link to create the first book.
 */
function BookListEmpty() {
	const t = useTranslations("routes.books.list");

	return (
		<div className="rounded-xl border border-outline-variant bg-surface px-6 py-14 text-center">
			<div className="mx-auto mb-4 inline-flex size-12 items-center justify-center rounded-xl bg-primary-container">
				<svg className="size-6 shrink-0" aria-hidden="true">
					<use href="#brand-mark" />
				</svg>
			</div>
			<p className="mb-6 text-base font-medium text-on-surface-variant">
				{t("empty")}
			</p>
			<Link
				to="/{-$locale}/books/new"
				className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
			>
				<svg className="size-4 shrink-0" aria-hidden="true">
					<use href="#plus" />
				</svg>
				<span>{t("addFirst")}</span>
			</Link>
		</div>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the fallback message when loading the books list fails.
 */
export function BookListError(_props: ErrorComponentProps) {
	const t = useTranslations("routes.books.list");

	return (
		<div
			role="alert"
			className="rounded-xl border border-outline-variant bg-surface px-6 py-10 text-center"
		>
			<div className="mx-auto mb-4 inline-flex size-11 items-center justify-center rounded-full bg-danger-container text-on-danger-container">
				<svg className="size-5 shrink-0" aria-hidden="true">
					<use href="#alert-circle" />
				</svg>
			</div>
			<p className="mb-1.5 text-base font-medium text-on-surface">
				{t("errorTitle")}
			</p>
			<p className="text-sm text-on-surface-variant">{t("errorSubtitle")}</p>
		</div>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Fetches and renders the sorted grid of book summary cards.
 */
export function BooksList() {
	const { sort } = Route.useSearch();
	const { data: bookList } = useSuspenseQuery(booksQueryOptions({ sort }));
	const t = useTranslations("routes.books.list");

	if (bookList.length === 0) {
		return <BookListEmpty />;
	}

	return (
		<div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
			{bookList.map((book) => (
				<Link
					key={book.id}
					to="/{-$locale}/books/$id"
					params={{ id: book.id }}
					className="group @container flex flex-col justify-between rounded-xl border border-outline-variant bg-surface p-5 transition-colors hover:border-outline hover:bg-surface-container/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary @sm:p-6"
				>
					<div>
						<h2 className="mb-1.5 text-lg font-semibold tracking-tight text-on-surface wrap-anywhere transition-colors group-hover:text-primary">
							{book.title}
						</h2>
						<p className="mb-3 text-sm font-medium text-on-surface-variant wrap-anywhere">
							{book.author}
						</p>
						<div className="mb-3">
							<span className="inline-block rounded-md bg-surface-container px-2 py-0.5 font-mono text-xs text-on-surface-variant">
								{t("isbnPrefix")} {book.isbn}
							</span>
						</div>
						{book.description ? (
							<p className="line-clamp-3 text-sm leading-relaxed text-on-surface-variant">
								{book.description}
							</p>
						) : null}
					</div>
					<div className="mt-5 flex flex-col gap-1 border-t border-outline-variant pt-3.5 text-xs text-on-surface-variant @xs:flex-row @xs:items-center @xs:justify-between">
						<span>{t("publishedPrefix")}</span>
						<span className="font-medium text-on-surface tabular-nums">
							{book.publishedYear}
						</span>
					</div>
				</Link>
			))}
		</div>
	);
}
