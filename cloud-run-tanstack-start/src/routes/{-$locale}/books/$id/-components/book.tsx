import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useSyncExternalStore } from "react";

import { bookQueryOptions } from "~/features/books/client";
import type { Book as BookRecord } from "~/features/books/schema";
import { getCurrentLocale } from "~/lib/i18n";
import { ErrorComponentProps } from "~/shared/error-boundary";
import { useTranslations } from "~/shared/i18n";

////////////////////////////////////////////////////////////////////////////////

const Route = getRouteApi("/{-$locale}/books/$id/");

////////////////////////////////////////////////////////////////////////////////

/**
 * Displays the full details, cover image, and timestamps for a book.
 */
export function Book() {
	const { id } = Route.useParams();
	const { data } = useSuspenseQuery(bookQueryOptions({ id }));
	const t = useTranslations("routes.books.details");

	return (
		<article className="overflow-hidden rounded-xl border border-outline-variant bg-surface">
			<div className="p-6 sm:p-8">
				<BookHeader book={data} />

				<div className="grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1fr)_auto]">
					<dl className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
						<div className="sm:col-span-2">
							<dt className="text-xs font-medium tracking-wider text-on-surface-variant uppercase">
								{t("author")}
							</dt>
							<dd className="mt-1.5 text-base font-medium text-on-surface">
								{data.author}
							</dd>
						</div>

						<div>
							<dt className="text-xs font-medium tracking-wider text-on-surface-variant uppercase">
								{t("isbn")}
							</dt>
							<dd className="mt-1.5">
								<span className="inline-flex items-center rounded-md border border-outline-variant bg-surface-container px-2.5 py-1 font-mono text-sm text-on-surface">
									{data.isbn}
								</span>
							</dd>
						</div>

						<div>
							<dt className="text-xs font-medium tracking-wider text-on-surface-variant uppercase">
								{t("publishedYear")}
							</dt>
							<dd className="mt-1.5 text-base font-medium text-on-surface tabular-nums">
								{data.publishedYear}
							</dd>
						</div>

						{data.description ? (
							<div className="sm:col-span-2">
								<dt className="text-xs font-medium tracking-wider text-on-surface-variant uppercase">
									{t("description")}
								</dt>
								<dd className="mt-1.5 text-sm leading-relaxed text-pretty text-on-surface-variant">
									{data.description}
								</dd>
							</div>
						) : null}
					</dl>

					{data.coverImageUrl ? (
						<div className="shrink-0">
							<h2 className="mb-2 text-xs font-medium tracking-wider text-on-surface-variant uppercase">
								{t("coverImage")}
							</h2>
							<div className="inline-block overflow-hidden rounded-xl border border-outline-variant bg-surface-container p-2">
								<img
									src={data.coverImageUrl}
									alt={t("coverAlt", { title: data.title })}
									className="max-w-xs rounded-lg object-cover"
								/>
							</div>
						</div>
					) : null}
				</div>
			</div>

			<BookMetadata book={data} />
		</article>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Displays the book title alongside edit and delete action links.
 */
function BookHeader(props: { book: BookRecord }) {
	const t = useTranslations("routes.books.details");

	return (
		<div className="mb-6 flex flex-col gap-4 border-b border-outline-variant pb-6 sm:flex-row sm:items-start sm:justify-between">
			<h1 className="text-2xl font-semibold tracking-tight text-balance wrap-anywhere text-on-surface sm:text-3xl">
				{props.book.title}
			</h1>
			<div className="flex shrink-0 flex-wrap items-center gap-2.5">
				<Link
					to="/{-$locale}/books/$id/edit"
					params={{ id: props.book.id }}
					className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
				>
					<svg className="size-4 shrink-0" aria-hidden="true">
						<use href="#pencil" />
					</svg>
					<span>{t("edit")}</span>
				</Link>
				<Link
					from="/{-$locale}/books/$id/"
					search={{ modal: "delete" }}
					className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface px-4 py-2 text-sm font-medium text-on-surface transition-colors hover:border-danger/50 hover:bg-danger-container hover:text-on-danger-container pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
				>
					<svg className="size-4 shrink-0" aria-hidden="true">
						<use href="#trash" />
					</svg>
					<span>{t("delete")}</span>
				</Link>
			</div>
		</div>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Displays creation and update dates, using a deterministic SSR format before
 * switching to the active locale after hydration.
 */
function BookMetadata(props: { book: BookRecord }) {
	const isClient = useSyncExternalStore(
		() => () => {},
		() => true,
		() => false,
	);
	const t = useTranslations("routes.books.details");
	const { locale } = getCurrentLocale();
	const formatter = new Intl.DateTimeFormat(isClient ? locale : "en-CA", {
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		timeZone: "UTC",
	});

	return (
		<footer className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant bg-surface-container/40 px-6 py-4 text-xs text-on-surface-variant tabular-nums sm:px-8">
			<p>{t("created", { date: formatter.format(props.book.createdAt) })}</p>
			<p>{t("updated", { date: formatter.format(props.book.updatedAt) })}</p>
		</footer>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders a pulsing placeholder while book details are loading.
 */
export function BookSkeleton() {
	return (
		<div className="overflow-hidden rounded-xl border border-outline-variant bg-surface">
			<div className="animate-pulse p-6 sm:p-8">
				<div className="mb-6 flex flex-col gap-4 border-b border-outline-variant pb-6 sm:flex-row sm:items-start sm:justify-between">
					<div className="h-8 w-2/3 rounded-lg bg-surface-high sm:w-1/2"></div>
					<div className="flex gap-2.5">
						<div className="h-9 w-22 rounded-full bg-surface-high"></div>
						<div className="h-9 w-24 rounded-full bg-surface-container"></div>
					</div>
				</div>

				<div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
					<div className="sm:col-span-2">
						<div className="mb-2 h-3 w-16 rounded bg-surface-container"></div>
						<div className="h-5 w-48 rounded bg-surface-high"></div>
					</div>
					<div>
						<div className="mb-2 h-3 w-12 rounded bg-surface-container"></div>
						<div className="h-7 w-40 rounded-md bg-surface-high"></div>
					</div>
					<div>
						<div className="mb-2 h-3 w-24 rounded bg-surface-container"></div>
						<div className="h-5 w-16 rounded bg-surface-high"></div>
					</div>
					<div className="sm:col-span-2">
						<div className="mb-2 h-3 w-20 rounded bg-surface-container"></div>
						<div className="space-y-2">
							<div className="h-4 w-full rounded bg-surface-container"></div>
							<div className="h-4 w-full rounded bg-surface-container"></div>
							<div className="h-4 w-3/4 rounded bg-surface-container"></div>
						</div>
					</div>
				</div>
			</div>

			<div className="flex animate-pulse flex-wrap items-center justify-between gap-2 border-t border-outline-variant bg-surface-container/40 px-6 py-4 sm:px-8">
				<div className="h-3.5 w-36 rounded bg-surface-high"></div>
				<div className="h-3.5 w-40 rounded bg-surface-high"></div>
			</div>
		</div>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the fallback message when loading book details fails.
 */
export function BookError(_props: ErrorComponentProps) {
	const t = useTranslations("routes.books.details");

	return (
		<div
			role="alert"
			className="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger-container p-6 text-on-danger-container"
		>
			<svg className="mt-0.5 size-5 shrink-0" aria-hidden="true">
				<use href="#alert-circle" />
			</svg>
			<div className="min-w-0 flex-1">
				<p className="font-medium">{t("errorTitle")}</p>
				<p className="mt-1 text-sm opacity-90">{t("errorSubtitle")}</p>
			</div>
		</div>
	);
}
