import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	getCookie: vi.fn<(name: string) => string | null>(),
}));

vi.mock("~/lib/cookies", async (importOriginal) => {
	const actual = await importOriginal<typeof import("~/lib/cookies")>();
	return {
		...actual,
		getCookie: mocks.getCookie,
	};
});

import { getTheme } from "~/shared/theme-toggle";

////////////////////////////////////////////////////////////////////////////////

describe("shared/theme-toggle", () => {
	beforeEach(() => {
		mocks.getCookie.mockReset();
	});

	describe("getTheme", () => {
		it("reads and validates the theme cookie", () => {
			mocks.getCookie.mockReturnValue("dark");
			expect(getTheme()).toBe("dark");
			expect(mocks.getCookie).toHaveBeenCalledWith("__app_theme");

			mocks.getCookie.mockReturnValue("light");
			expect(getTheme()).toBe("light");

			for (const invalid of [null, "", "system", "DARK"]) {
				mocks.getCookie.mockReturnValue(invalid);
				expect(getTheme()).toBeNull();
			}
		});
	});
});
