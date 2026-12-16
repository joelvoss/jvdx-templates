import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	getServerCookie: vi.fn<(name: string) => string | undefined>(),
}));

vi.mock("@tanstack/react-start", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@tanstack/react-start")>();
	return {
		...actual,
		createIsomorphicFn: () => {
			let serverImpl: ((...args: any[]) => unknown) | undefined;
			let clientImpl: ((...args: any[]) => unknown) | undefined;
			const builder = {
				server(fn: (...args: any[]) => unknown) {
					serverImpl = fn;
					return builder;
				},
				client(fn: (...args: any[]) => unknown) {
					clientImpl = fn;
					return (...args: any[]) =>
						typeof document === "undefined"
							? serverImpl?.(...args)
							: clientImpl?.(...args);
				},
			};
			return builder;
		},
	};
});

vi.mock("@tanstack/react-start/server", () => ({
	getCookie: mocks.getServerCookie,
}));

import {
	getCookie,
	readCookie,
	serializeCookie,
	themeCookieName,
} from "~/lib/cookies";

////////////////////////////////////////////////////////////////////////////////

describe("lib/cookies", () => {
	beforeEach(() => {
		mocks.getServerCookie.mockReset();
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	describe("readCookie", () => {
		it("extracts and URI-decodes matching cookies", () => {
			expect(
				readCookie("foo=bar; __app_theme=dark; baz=qux", "__app_theme"),
			).toBe("dark");
			expect(readCookie("a=1%3D2%203", "a")).toBe("1=2 3");
		});

		it("returns null for absent, empty, or malformed cookies", () => {
			expect(readCookie(null, "__app_theme")).toBeNull();
			expect(readCookie("", "__app_theme")).toBeNull();
			expect(readCookie("malformed; other=value", "__app_theme")).toBeNull();
			expect(readCookie("__app_theme=%E0%A4%A", "__app_theme")).toBeNull();
		});
	});

	describe("serializeCookie", () => {
		it("serializes defaults and optional attributes", () => {
			expect(serializeCookie("__app_theme", "dark")).toBe(
				"__app_theme=dark; Path=/; SameSite=Lax",
			);
			expect(
				serializeCookie("__app_locale", "de-DE", {
					httpOnly: true,
					secure: true,
					maxAge: 0,
					sameSite: "Strict",
					path: "/de",
				}),
			).toBe(
				"__app_locale=de-DE; Path=/de; Max-Age=0; HttpOnly; SameSite=Strict; Secure",
			);
			expect(serializeCookie("k", "a b=c")).toBe(
				"k=a%20b%3Dc; Path=/; SameSite=Lax",
			);
		});
	});

	describe("getCookie", () => {
		it("reads from server request cookies when document is absent", () => {
			mocks.getServerCookie.mockReturnValue("dark");
			expect(getCookie(themeCookieName)).toBe("dark");
			expect(mocks.getServerCookie).toHaveBeenCalledWith("__app_theme");

			mocks.getServerCookie.mockReturnValue(undefined);
			expect(getCookie(themeCookieName)).toBeNull();
		});

		it("reads from document.cookie on the client", () => {
			const documentMock = { cookie: "foo=bar; __app_theme=light" };
			vi.stubGlobal("document", documentMock);
			expect(getCookie(themeCookieName)).toBe("light");

			documentMock.cookie = "other=value";
			expect(getCookie(themeCookieName)).toBeNull();
		});
	});
});
