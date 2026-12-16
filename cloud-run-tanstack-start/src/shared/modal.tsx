import {
	ModalOverlay,
	ModalOverlayProps,
	Modal as RACModal,
} from "react-aria-components";

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders a centered React Aria modal dialog over a blurred backdrop overlay.
 */
export function Modal(props: ModalOverlayProps) {
	const {
		isOpen: _isOpen,
		isDismissable: _isDismissable,
		onOpenChange: _onOpenChange,
		...modalProps
	} = props;

	return (
		<ModalOverlay
			{...props}
			className="absolute top-0 left-0 isolate z-20 h-(--page-height) w-full bg-black/45 text-center backdrop-blur-xs duration-200 entering:ease-out entering:animate-in entering:fade-in exiting:ease-in exiting:animate-out exiting:fade-out"
		>
			<div className="sticky top-0 left-0 box-border flex h-(--visual-viewport-height) w-full items-center justify-center p-4">
				<RACModal
					{...modalProps}
					className="max-h-[calc(var(--visual-viewport-height)*0.9)] w-full max-w-[min(90vw,450px)] rounded-3xl border border-outline-variant bg-surface bg-clip-padding text-start align-middle font-sans text-on-surface shadow-2xl duration-200 forced-colors:bg-[Canvas] entering:ease-out entering:animate-in entering:zoom-in-95 entering:fade-in exiting:ease-in exiting:animate-out exiting:zoom-out-95 exiting:fade-out"
				/>
			</div>
		</ModalOverlay>
	);
}
