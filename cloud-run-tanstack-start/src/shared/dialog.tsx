import { type DialogProps, Dialog as RACDialog } from "react-aria-components";

import { clsx } from "~/lib/clsx";

/**
 * Styled wrapper around React Aria's `Dialog` with padding and scroll bounds.
 */
export function Dialog(props: DialogProps) {
	return (
		<RACDialog
			{...props}
			className={clsx(
				"relative box-border max-h-[inherit] overflow-auto p-6 text-on-surface outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [[data-placement]>&]:p-4",
				props.className,
			)}
		/>
	);
}
