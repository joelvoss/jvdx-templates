import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

vi.mock("~/shared/i18n", async () => {
	const { messages } = await import("~/translations");
	return {
		useTranslations: () => (key: string) => {
			const subkey = key.replace("theme.", "") as
				| "switchToLight"
				| "switchToDark";
			return messages.en.shared.navigation.theme[subkey];
		},
	};
});

import { ThemeToggle } from "~/shared/theme-toggle";

////////////////////////////////////////////////////////////////////////////////

function stubPrefersDark(initialMatches: boolean) {
	let matches = initialMatches;
	const changeListeners = new Set<() => void>();
	const mediaQuery = {
		get matches() {
			return matches;
		},
		media: "(prefers-color-scheme: dark)",
		addEventListener: vi.fn((event: string, listener: () => void) => {
			if (event === "change") changeListeners.add(listener);
		}),
		removeEventListener: vi.fn((event: string, listener: () => void) => {
			if (event === "change") changeListeners.delete(listener);
		}),
	};

	vi.spyOn(window, "matchMedia").mockReturnValue(
		mediaQuery as unknown as MediaQueryList,
	);

	return {
		mediaQuery,
		setMatches(next: boolean) {
			matches = next;
			for (const listener of changeListeners) listener();
		},
	};
}

////////////////////////////////////////////////////////////////////////////////

describe("ThemeToggle", () => {
	afterEach(() => {
		delete document.documentElement.dataset.theme;
		document.cookie = "__app_theme=; Path=/; Max-Age=0";
		vi.restoreAllMocks();
	});

	it("prefers data-theme over OS preference and falls back to matchMedia", async () => {
		const media = stubPrefersDark(true);
		document.documentElement.dataset.theme = "light";

		const screen = await render(<ThemeToggle />);
		const button = screen.getByRole("button");
		await expect.element(button).toHaveAccessibleName("Switch to dark mode");
		expect(button.element().querySelector("use")?.getAttribute("href")).toBe(
			"#moon",
		);

		delete document.documentElement.dataset.theme;
		media.setMatches(true);
		await expect.element(button).toHaveAccessibleName("Switch to light mode");
		expect(button.element().querySelector("use")?.getAttribute("href")).toBe(
			"#sun",
		);

		media.setMatches(false);
		await expect.element(button).toHaveAccessibleName("Switch to dark mode");

		await screen.unmount();
		expect(media.mediaQuery.removeEventListener).toHaveBeenCalledTimes(1);
	});

	it("toggles data-theme, persists cookie, and syncs multiple toggles", async () => {
		stubPrefersDark(false);
		const screen = await render(
			<>
				<ThemeToggle />
				<ThemeToggle />
			</>,
		);

		const buttons = screen.getByRole("button", { name: "Switch to dark mode" });
		await expect.element(buttons.nth(0)).toBeInTheDocument();
		await expect.element(buttons.nth(1)).toBeInTheDocument();

		await buttons.nth(0).click();

		expect(document.documentElement.dataset.theme).toBe("dark");
		expect(document.cookie).toContain("__app_theme=dark");

		const lightButtons = screen.getByRole("button", {
			name: "Switch to light mode",
		});
		await expect.element(lightButtons.nth(0)).toBeInTheDocument();
		await expect.element(lightButtons.nth(1)).toBeInTheDocument();

		await lightButtons.nth(1).click();

		expect(document.documentElement.dataset.theme).toBe("light");
		expect(document.cookie).toContain("__app_theme=light");
	});
});
