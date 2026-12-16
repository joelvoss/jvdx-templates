import { afterEach, describe, expect, it, vi } from "vitest";

import { NetworkError, request } from "~/lib/requests";

describe("lib/requests", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("defaults credentials to same-origin and parses JSON responses", async () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(JSON.stringify({ ok: true }), {
				status: 200,
				headers: { "content-type": "application/json" },
			}),
		);

		const result = await request.get<{ ok: boolean }>("/api/health");

		expect(result).toEqual({ ok: true });
		expect(fetchSpy).toHaveBeenCalledTimes(1);
		const [, init] = fetchSpy.mock.calls[0];
		expect(init?.method).toBe("GET");
		expect(init?.credentials).toBe("same-origin");
	});

	it("serializes plain object bodies as JSON and sets content-type", async () => {
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(
				new Response(JSON.stringify({ id: "1" }), { status: 201 }),
			);

		const data = await request.post<{ id: string }>("/api/books", {
			body: { title: "Clean Code" },
		});

		expect(data).toEqual({ id: "1" });
		const [, init] = fetchSpy.mock.calls[0];
		expect(init?.method).toBe("POST");
		expect(init?.body).toBe(JSON.stringify({ title: "Clean Code" }));
		expect(new Headers(init?.headers).get("content-type")).toBe(
			"application/json",
		);
	});

	it("does not overwrite custom content-type or stringify native fetch bodies", async () => {
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async () => new Response("ok", { status: 200 }));

		const formData = new FormData();
		formData.append("name", "test");
		const params = new URLSearchParams({ q: "books" });
		const blob = new Blob(["hello"], { type: "text/plain" });
		const buffer = new ArrayBuffer(4);
		const view = new Uint8Array([1, 2, 3]);
		const stream = new ReadableStream();

		for (const body of [formData, params, blob, buffer, view, stream]) {
			await request.put("/api/upload", { body });
			const [, init] = fetchSpy.mock.calls.at(-1)!;
			expect(init?.body).toBe(body);
			expect(new Headers(init?.headers).has("content-type")).toBe(false);
		}
	});

	it("falls back to raw text for non-JSON responses and handles empty 204 responses", async () => {
		vi.spyOn(globalThis, "fetch")
			.mockResolvedValueOnce(new Response("plain text", { status: 200 }))
			.mockResolvedValueOnce(new Response(null, { status: 204 }));

		expect(await request.get<string>("/api/text")).toBe("plain text");
		expect(await request.delete("/api/books/1")).toBeUndefined();
	});

	it("throws NetworkError with status, statusText, and parsed data on error responses", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(JSON.stringify({ error: "Not Found" }), {
				status: 404,
				statusText: "Not Found",
			}),
		);

		let caught: unknown;
		try {
			await request.patch("/api/books/missing", {
				body: { title: "Updated" },
			});
		} catch (error) {
			caught = error;
		}

		expect(caught).toBeInstanceOf(NetworkError);
		expect(caught).toMatchObject({
			name: "NetworkError",
			status: 404,
			statusText: "Not Found",
			data: { error: "Not Found" },
		});
	});

	it("exposes head and options convenience methods", async () => {
		const fetchSpy = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async () => new Response(null, { status: 200 }));

		await request.head("/api/books");
		expect(fetchSpy.mock.calls.at(-1)?.[1]?.method).toBe("HEAD");

		await request.options("/api/books");
		expect(fetchSpy.mock.calls.at(-1)?.[1]?.method).toBe("OPTIONS");
	});
});
