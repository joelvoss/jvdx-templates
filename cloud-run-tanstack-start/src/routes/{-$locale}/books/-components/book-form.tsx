import { Link } from "@tanstack/react-router";
import type * as v from "valibot";

import type {
	Book,
	CreateBookSchema,
	UpdateBookSchema,
} from "~/features/books/schema";
import { FormField } from "~/shared/form-field";
import { useTranslations } from "~/shared/i18n";

////////////////////////////////////////////////////////////////////////////////

interface BookFormProps {
	id?: string;
	book?: Pick<
		Book,
		| "id"
		| "title"
		| "author"
		| "isbn"
		| "publishedYear"
		| "description"
		| "coverImageUrl"
	>;
	issues?:
		| v.FlatErrors<typeof CreateBookSchema>
		| v.FlatErrors<typeof UpdateBookSchema>;
	globalErrorTitle: string;
	submitLabel: string;
	isPending: boolean;
	onSubmit: (data: FormData) => void;
	cancelTo: "/{-$locale}/books" | "/{-$locale}/books/$id";
}

const CURRENT_YEAR = new Date().getFullYear();

////////////////////////////////////////////////////////////////////////////////

/**
 * Shared create/edit form for book records with field-level validation issues
 * and a top-level error alert banner.
 */
export function BookForm(props: BookFormProps) {
	const t = useTranslations("routes.books.form");
	const fieldIssues = props.issues?.nested;
	const globalErrors = props.issues?.root;

	return (
		<>
			{globalErrors?.length ? (
				<div
					role="alert"
					className="mb-6 flex items-start gap-3 rounded-xl border border-danger/30 bg-danger-container p-4 text-sm text-on-danger-container"
				>
					<svg className="mt-0.5 size-4 shrink-0" aria-hidden="true">
						<use href="#alert-circle" />
					</svg>
					<div className="min-w-0 flex-1">
						<p className="font-medium">{props.globalErrorTitle}</p>
						<ul className="mt-1.5 list-disc space-y-1 ps-5">
							{globalErrors.map((message, index) => (
								<li key={index}>{message}</li>
							))}
						</ul>
					</div>
				</div>
			) : null}

			<form
				className="space-y-6 rounded-xl border border-outline-variant bg-surface p-6 sm:p-8"
				onSubmit={(e) => {
					e.preventDefault();
					e.stopPropagation();
					props.onSubmit(new FormData(e.currentTarget));
				}}
			>
				{props.book?.id ? (
					<input type="hidden" name="id" value={props.book.id} />
				) : null}

				<FormField
					name="title"
					label={t("fields.title")}
					required
					defaultValue={props.book?.title}
					issue={fieldIssues?.title ? t("validation.titleMin") : undefined}
				/>
				<FormField
					name="author"
					label={t("fields.author")}
					required
					defaultValue={props.book?.author}
					issue={fieldIssues?.author ? t("validation.authorMin") : undefined}
				/>
				<div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
					<FormField
						name="isbn"
						label={t("fields.isbn")}
						required
						placeholder={t("placeholders.isbn")}
						defaultValue={props.book?.isbn}
						className="font-mono"
						issue={fieldIssues?.isbn ? t("validation.isbnInvalid") : undefined}
					/>
					<FormField
						name="publishedYear"
						label={t("fields.publishedYear")}
						required
						type="number"
						min="1000"
						max={CURRENT_YEAR}
						defaultValue={props.book?.publishedYear}
						className="tabular-nums"
						issue={
							fieldIssues?.publishedYear
								? t("validation.publishedYearRange", { year: CURRENT_YEAR })
								: undefined
						}
					/>
				</div>
				<FormField
					name="description"
					label={t("fields.description")}
					type="textarea"
					rows={4}
					defaultValue={props.book?.description}
					issue={
						fieldIssues?.description
							? t("validation.descriptionMin")
							: undefined
					}
				/>
				<FormField
					name="coverImageUrl"
					label={t("fields.coverImageUrl")}
					placeholder={t("placeholders.coverImageUrl")}
					defaultValue={props.book?.coverImageUrl}
					issue={
						fieldIssues?.coverImageUrl
							? t("validation.coverImageUrlInvalid")
							: undefined
					}
				/>

				<div className="flex flex-col-reverse gap-3 border-t border-outline-variant pt-6 sm:flex-row sm:justify-end">
					{props.cancelTo === "/{-$locale}/books/$id" ? (
						<Link
							to="/{-$locale}/books/$id"
							params={{ id: props.id! }}
							className="inline-flex items-center justify-center rounded-full border border-outline-variant bg-surface px-6 py-2.5 text-center text-sm font-medium text-on-surface transition-colors hover:bg-surface-container pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
						>
							{t("actions.cancel")}
						</Link>
					) : (
						<Link
							to="/{-$locale}/books"
							className="inline-flex items-center justify-center rounded-full border border-outline-variant bg-surface px-6 py-2.5 text-center text-sm font-medium text-on-surface transition-colors hover:bg-surface-container pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
						>
							{t("actions.cancel")}
						</Link>
					)}

					<button
						type="submit"
						disabled={props.isPending}
						className="inline-flex cursor-pointer items-center justify-center rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
					>
						{props.isPending ? t("actions.saving") : props.submitLabel}
					</button>
				</div>
			</form>
		</>
	);
}
