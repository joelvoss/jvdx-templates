import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

import { ErrorBoundary } from "~/shared/error-boundary";

////////////////////////////////////////////////////////////////////////////////

vi.mock("@tanstack/react-router", () => {
	return {
		isNotFound: (error: any) => error?.message === "NF",
	};
});

////////////////////////////////////////////////////////////////////////////////

type BombProps = { boom: boolean; message?: string };

/**
 * Throws when `boom` is true so tests can trigger the error boundary.
 */
function Bomb({ boom, message = "boom" }: BombProps) {
	if (boom) throw new Error(message);
	return <div data-testid="ok">ok</div>;
}

////////////////////////////////////////////////////////////////////////////////

describe("ErrorBoundary", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("renders children when there is no error", async () => {
		const screen = await render(
			<ErrorBoundary fallback={<div data-testid="fallback" />}>
				<div data-testid="ok">ok</div>
			</ErrorBoundary>,
		);

		await expect.element(screen.getByTestId("ok")).toBeInTheDocument();
	});

	it("renders fallback when a child throws", async () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);

		const screen = await render(
			<ErrorBoundary
				fallback={({ error }) => (
					<div data-testid="fallback">{error?.message}</div>
				)}
			>
				<Bomb boom />
			</ErrorBoundary>,
		);

		await expect
			.element(screen.getByTestId("fallback"))
			.toHaveTextContent("boom");
	});

	it("resets when resetKey changes", async () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);

		/**
		 * Holds toggle controls to clear the error and bump `resetKey`.
		 */
		function Wrapper() {
			const [boom, setBoom] = useState(true);
			const [resetKey, setResetKey] = useState(0);

			return (
				<div>
					<button
						data-testid="fix"
						onClick={() => {
							setBoom(false);
							setResetKey((k) => k + 1);
						}}
					>
						fix
					</button>
					<ErrorBoundary
						getResetKey={() => resetKey}
						fallback={({ error }) => (
							<div data-testid="fallback">{error?.message}</div>
						)}
					>
						<Bomb boom={boom} />
					</ErrorBoundary>
				</div>
			);
		}

		const screen = await render(<Wrapper />);
		await expect.element(screen.getByTestId("fallback")).toBeInTheDocument();

		await screen.getByTestId("fix").click();

		await expect.element(screen.getByTestId("ok")).toBeInTheDocument();
	});

	it("maps notFound errors to a friendly message", async () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);

		const screen = await render(
			<ErrorBoundary
				fallback={({ error }) => (
					<div data-testid="fallback">{error?.message}</div>
				)}
			>
				<Bomb boom message="NF" />
			</ErrorBoundary>,
		);

		await expect
			.element(screen.getByTestId("fallback"))
			.toHaveTextContent("The requested resource was not found");
	});
});
