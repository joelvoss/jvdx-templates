import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";

import {
	bookQueryOptions,
	updateBookMutationOpts,
} from "~/features/books/client";
import { ErrorComponentProps } from "~/shared/error-boundary";
import { useTranslations } from "~/shared/i18n";
import { toastQueue } from "~/shared/toast";

import { BookForm } from "../../../-components/book-form";

////////////////////////////////////////////////////////////////////////////////

const Route = getRouteApi("/{-$locale}/books/$id/edit/");

////////////////////////////////////////////////////////////////////////////////

/**
 * Loads the current book and submits edits through `BookForm`.
 */
export function EditBook() {
	const { id } = Route.useParams();
	const { data } = useSuspenseQuery(bookQueryOptions({ id }));
	const t = useTranslations("routes.books.form");

	const { mutate, isPending, error } = useMutation({
		...updateBookMutationOpts({ id }),
		onSuccess: () => {
			toastQueue.add(
				{
					title: t("toasts.updatedTitle"),
					description: t("toasts.updatedDescription"),
				},
				{ timeout: 5000 },
			);
		},
	});

	return (
		<BookForm
			id={id}
			book={data}
			onSubmit={mutate}
			isPending={isPending}
			globalErrorTitle={t("updateErrorTitle")}
			submitLabel={t("actions.save")}
			cancelTo="/{-$locale}/books/$id"
			issues={error?.issues}
		/>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders a pulsing form placeholder while the book record is loading.
 */
export function EditBookSkeleton() {
	return (
		<div className="rounded-xl border border-outline-variant bg-surface p-6 sm:p-8">
			<div className="animate-pulse space-y-6">
				<div>
					<div className="mb-2 h-4 w-16 rounded bg-surface-container"></div>
					<div className="h-10 w-full rounded-lg bg-surface-high"></div>
				</div>
				<div>
					<div className="mb-2 h-4 w-20 rounded bg-surface-container"></div>
					<div className="h-10 w-full rounded-lg bg-surface-high"></div>
				</div>
				<div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
					<div>
						<div className="mb-2 h-4 w-14 rounded bg-surface-container"></div>
						<div className="h-10 w-full rounded-lg bg-surface-high"></div>
					</div>
					<div>
						<div className="mb-2 h-4 w-28 rounded bg-surface-container"></div>
						<div className="h-10 w-full rounded-lg bg-surface-high"></div>
					</div>
				</div>
				<div>
					<div className="mb-2 h-4 w-24 rounded bg-surface-container"></div>
					<div className="h-24 w-full rounded-lg bg-surface-high"></div>
				</div>
				<div>
					<div className="mb-2 h-4 w-32 rounded bg-surface-container"></div>
					<div className="h-10 w-full rounded-lg bg-surface-high"></div>
				</div>
				<div className="flex flex-col-reverse gap-3 border-t border-outline-variant pt-6 sm:flex-row sm:justify-end">
					<div className="h-10 w-full rounded-full bg-surface-container sm:w-24"></div>
					<div className="h-10 w-full rounded-full bg-surface-high sm:w-32"></div>
				</div>
			</div>
		</div>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the fallback message when loading the book for editing fails.
 */
export function EditBookError(_props: ErrorComponentProps) {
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
