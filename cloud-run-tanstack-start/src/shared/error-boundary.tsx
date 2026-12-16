import { isNotFound } from "@tanstack/react-router";
import { Component, createElement } from "react";

////////////////////////////////////////////////////////////////////////////////

export interface ErrorComponentProps {
	error: Error | null;
	reset: () => void;
}

interface ErrorBoundaryProps {
	children: React.ReactNode;
	fallback: React.ReactNode | ((props: ErrorComponentProps) => React.ReactNode);
	getResetKey?: () => number | string | undefined;
}

interface ErrorBoundaryState {
	error: Error | null;
	resetKey?: number | string;
}

/**
 * React error boundary that renders a fallback UI for subtree failures and
 * automatically resets when `getResetKey` changes.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps> {
	state: ErrorBoundaryState = { error: null };

	// Syncs the latest reset key from props into state.
	static getDerivedStateFromProps(props: ErrorBoundaryProps) {
		return { resetKey: props.getResetKey?.() };
	}

	// Captures errors thrown by descendant components into boundary state.
	static getDerivedStateFromError(error: Error) {
		return { error };
	}

	// Clears the captured error so children can render again.
	reset() {
		this.setState({ error: null });
	}

	// Resets a captured error once `getResetKey` returns a new value.
	componentDidUpdate(
		_prevProps: ErrorBoundaryProps,
		prevState: ErrorBoundaryState,
	): void {
		if (prevState.error && prevState.resetKey !== this.state.resetKey) {
			this.reset();
		}
	}

	//Renders children normally or delegates to the fallback when errored.
	render() {
		if (this.state.error) {
			let error: Error | null = this.state.error;
			if (isNotFound(this.state.error)) {
				error = new Error("The requested resource was not found");
			}
			// Suppress stale errors while a reset key transition is in flight.
			if (this.state.resetKey !== this.props.getResetKey?.()) {
				error = null;
			}
			const errorProps = { error, reset: () => this.reset() };

			if (typeof this.props.fallback === "function") {
				return createElement(this.props.fallback, errorProps);
			}
			return this.props.fallback;
		}

		return this.props.children;
	}
}
