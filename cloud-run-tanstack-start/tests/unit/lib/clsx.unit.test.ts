import { describe, expect, it } from "vitest";

import { clsx } from "~/lib/clsx";

describe("lib/clsx", () => {
	it("joins truthy strings and numbers", () => {
		expect(clsx("foo", 0, "bar", false, 42, -1, 3.14)).toBe(
			"foo bar 42 -1 3.14",
		);
		expect(clsx()).toBe("");
	});

	it("flattens nested arrays and ignores empty values", () => {
		expect(clsx(["foo", ["bar", null], undefined, "baz"])).toBe("foo bar baz");
	});

	it("includes keys for truthy object values", () => {
		expect(clsx({ active: true, disabled: false, hidden: 1 })).toBe(
			"active hidden",
		);
	});

	it("combines strings, arrays, objects, and conditional values", () => {
		expect(clsx("button", ["large", { active: true }], null)).toBe(
			"button large active",
		);
	});
});
