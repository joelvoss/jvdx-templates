import { CSSProperties } from "react";
import {
	UNSTABLE_ToastRegion as RACToastRegion,
	UNSTABLE_Toast as RACToast,
	UNSTABLE_ToastQueue as RACToastQueue,
	UNSTABLE_ToastContent as RACToastContent,
	type ToastProps,
	Button as RACButton,
	Text as RACText,
} from "react-aria-components";
import { flushSync } from "react-dom";

////////////////////////////////////////////////////////////////////////////////

export interface TContent {
	title: string;
	description?: string;
}

/**
 * Shared toast notification queue used across routes and mutations.
 */
export const toastQueue = new RACToastQueue<TContent>({
	// Wraps toast queue mutations in a CSS view transition when supported.
	wrapUpdate(fn) {
		if ("startViewTransition" in document) {
			document.startViewTransition(() => {
				flushSync(fn);
			});
		} else {
			fn();
		}
	},
});

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the fixed viewport container for active toast notifications.
 */
export function ToastRegion() {
	return (
		<RACToastRegion
			queue={toastQueue}
			className="fixed inset-e-4 bottom-4 z-30 flex flex-col-reverse gap-2 rounded-xl outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary focus-visible:outline-solid"
		>
			{({ toast }) => (
				<Toast toast={toast}>
					<svg className="size-4 shrink-0 text-success" aria-hidden="true">
						<use href="#check-circle" />
					</svg>
					<RACToastContent className="flex min-w-0 flex-1 flex-col gap-0.5">
						<RACText
							slot="title"
							className="text-sm font-semibold text-inverse-on-surface"
						>
							{toast.content.title}
						</RACText>
						{toast.content.description && (
							<RACText
								slot="description"
								className="text-xs text-inverse-on-surface/80"
							>
								{toast.content.description}
							</RACText>
						)}
					</RACToastContent>
					<RACButton
						slot="close"
						aria-label="Close"
						className="flex size-8 flex-none cursor-pointer appearance-none items-center justify-center rounded-full border-none bg-transparent p-0 text-inverse-on-surface/80 outline-none [-webkit-tap-highlight-color:transparent] transition-colors hover:bg-inverse-on-surface/10 hover:text-inverse-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-inverse-on-surface focus-visible:outline-solid pressed:bg-inverse-on-surface/15"
					>
						<svg className="size-4" aria-hidden="true">
							<use href="#close" />
						</svg>
					</RACButton>
				</Toast>
			)}
		</RACToastRegion>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders a styled toast item with a unique view-transition name.
 */
function Toast(props: ToastProps<TContent>) {
	return (
		<RACToast
			{...props}
			style={{ viewTransitionName: props.toast.key } as CSSProperties}
			className="flex w-80 max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl bg-inverse-surface px-4 py-3 font-sans text-inverse-on-surface shadow-lg outline-none [view-transition-class:toast] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary focus-visible:outline-solid forced-colors:outline"
		/>
	);
}
