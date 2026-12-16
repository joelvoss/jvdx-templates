import { TextArea } from "react-aria-components";

import { clsx } from "~/lib/clsx";

////////////////////////////////////////////////////////////////////////////////

type InputType =
	| "color"
	| "date"
	| "datetime-local"
	| "email"
	| "file"
	| "hidden"
	| "month"
	| "number"
	| "password"
	| "range"
	| "search"
	| "tel"
	| "text"
	| "time"
	| "url"
	| "week";

type BaseFormFieldProps = {
	name: string;
	label: string;
	issue?: string;
};

type TextAreaFieldProps = BaseFormFieldProps &
	Omit<
		React.ComponentProps<typeof TextArea>,
		"name" | "children" | "className" | "style"
	> & {
		type: "textarea";
		className?: string;
		style?: React.CSSProperties;
	};

type InputFieldProps = BaseFormFieldProps &
	Omit<React.ComponentProps<"input">, "name" | "type"> & {
		type?: InputType;
	};

export type FormFieldProps = InputFieldProps | TextAreaFieldProps;

/**
 * Renders a labeled `<input>` or auto-sizing React Aria `<TextArea>` along
 * with required markers and inline validation messages.
 */
export function FormField(props: FormFieldProps) {
	const id = props.id || props.name;
	const required = props.required || false;

	return (
		<div>
			<label
				htmlFor={id}
				className="mb-1.5 block text-sm font-medium text-on-surface"
			>
				{props.label}
				{required ? (
					<span className="ms-0.5 text-danger" aria-hidden="true">
						*
					</span>
				) : null}
			</label>

			{renderControl(props, id, required)}

			{props.issue ? (
				<p id={`${id}-issue`} className="mt-1.5 text-sm text-danger">
					{props.issue}
				</p>
			) : null}
		</div>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the underlying `<input>` or `<TextArea>` control for `FormField`.
 */
function renderControl(props: FormFieldProps, id: string, required: boolean) {
	const controlClassName = clsx(
		"w-full rounded-lg border bg-surface px-3.5 py-2 text-sm text-on-surface transition-colors placeholder:text-on-surface-variant/70",
		"pointer-coarse:min-h-11 pointer-coarse:py-2.5",
		"focus:outline-2 focus:outline-offset-0",
		"disabled:cursor-not-allowed disabled:bg-surface-container disabled:text-on-surface-variant disabled:opacity-70",
		"read-only:bg-surface-container/60",
		props.issue
			? "border-danger focus:border-danger focus:outline-danger/25"
			: "border-outline hover:border-on-surface-variant focus:border-primary focus:outline-primary/25",
		props.className,
	);

	const invalidProps = props.issue
		? {
				"aria-invalid": true as const,
				"aria-describedby": `${id}-issue`,
			}
		: {};

	if (props.type === "textarea") {
		const {
			label: _label,
			issue: _issue,
			id: _id,
			type: _type,
			required: _required,
			rows,
			style,
			className: _className,
			...rest
		} = props;

		return (
			<TextArea
				{...rest}
				{...invalidProps}
				id={id}
				required={required}
				rows={rows}
				// NOTE(joel): field-sizing-content is required to make the textarea
				// grow with content, but it also causes the rows prop to not work,
				// so we have to set the minHeight manually based on the rows prop if
				// it's provided. We have to use the style prop since tailwind
				// doesn't support dynamic runtime values.
				style={rows ? { minHeight: `calc(${rows}lh + 1rem)`, ...style } : style}
				className={clsx("field-sizing-content", controlClassName)}
			/>
		);
	}

	const {
		label: _label,
		issue: _issue,
		id: _id,
		type = "text",
		required: _required,
		className: _className,
		...rest
	} = props;

	return (
		<input
			{...rest}
			{...invalidProps}
			type={type}
			id={id}
			required={required}
			className={controlClassName}
		/>
	);
}
