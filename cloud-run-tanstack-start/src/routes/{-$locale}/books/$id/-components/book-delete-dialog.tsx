import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Heading } from "react-aria-components";

import {
	bookQueryOptions,
	deleteBookMutationOpts,
} from "~/features/books/client";
import { Dialog } from "~/shared/dialog";
import { useTranslations } from "~/shared/i18n";
import { Modal } from "~/shared/modal";
import { toastQueue } from "~/shared/toast";

////////////////////////////////////////////////////////////////////////////////

const Route = getRouteApi("/{-$locale}/books/$id/");

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the URL-driven delete confirmation modal for the active book record.
 */
export function BookDeleteDialog() {
	const { id } = Route.useParams();
	const { data } = useSuspenseQuery(bookQueryOptions({ id }));
	const t = useTranslations("routes.books.deleteDialog");

	const { modal } = Route.useSearch();
	const showDelete = modal === "delete";

	const { mutate, isPending, error, reset } = useMutation(
		deleteBookMutationOpts({ id }),
	);
	const navigate = Route.useNavigate();

	// Clears prior mutation errors and closes the dialog via search params.
	const closeModal = () => {
		reset();
		void navigate({
			search: (old: { modal?: "delete" }) => ({ ...old, modal: undefined }),
		});
	};

	// Runs the delete mutation, shows a confirmation toast, and returns home.
	const onDelete = () => {
		mutate(undefined, {
			onSuccess: () => {
				toastQueue.add(
					{
						title: t("toastTitle"),
						description: t("toastDescription", { title: data.title }),
					},
					{ timeout: 5000 },
				);
				void navigate({ to: "/{-$locale}/books" });
			},
		});
	};

	const globalErrors = error?.issues
		? [
				...(error.issues.root ?? []),
				...(error.issues.other ?? []),
				...Object.values(error.issues.nested ?? {}).flat(),
			]
		: undefined;

	return (
		<Modal isDismissable isOpen={showDelete} onOpenChange={closeModal}>
			<Dialog>
				<Heading
					slot="title"
					className="text-xl font-semibold tracking-tight text-on-surface"
				>
					{t("title")}
				</Heading>
				<p className="mt-3 text-sm leading-relaxed text-pretty text-on-surface-variant">
					{t.rich("confirm", {
						strong: (chunks) => (
							<strong className="font-semibold text-on-surface">
								{chunks}
							</strong>
						),
						title: data.title,
					})}
				</p>

				{globalErrors?.length ? (
					<div
						role="alert"
						className="mt-5 flex items-start gap-3 rounded-xl border border-danger/30 bg-danger-container p-3.5 text-sm text-on-danger-container"
					>
						<svg className="mt-0.5 size-4 shrink-0" aria-hidden="true">
							<use href="#alert-circle" />
						</svg>
						<div className="min-w-0 flex-1">
							<p className="font-medium">{t("errorTitle")}</p>
							<ul className="mt-1.5 list-disc space-y-1 ps-5">
								{globalErrors.map((message, index) => (
									<li key={index}>{message}</li>
								))}
							</ul>
						</div>
					</div>
				) : null}

				<div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
					<button
						type="button"
						onClick={closeModal}
						disabled={isPending}
						className="cursor-pointer rounded-full border border-outline-variant bg-surface px-5 py-2.5 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
					>
						{t("cancel")}
					</button>
					<button
						type="button"
						onClick={onDelete}
						disabled={isPending}
						className="cursor-pointer rounded-full bg-danger px-5 py-2.5 text-sm font-medium text-on-primary transition-colors hover:bg-danger/90 disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
					>
						{isPending ? t("deleting") : t("delete")}
					</button>
				</div>
			</Dialog>
		</Modal>
	);
}
