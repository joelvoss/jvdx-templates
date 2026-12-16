/**
 * Error thrown by `request` for non-2xx HTTP responses, carrying status
 * metadata and the parsed response payload.
 */
export class NetworkError<T = unknown> extends Error {
	status: number;
	statusText: string;
	data: T;

	/**
	 * Initializes the error with HTTP status details and parsed payload data.
	 */
	constructor(message: string, status: number, statusText: string, data: T) {
		super(message);
		this.name = "NetworkError";
		this.status = status;
		this.statusText = statusText;
		this.data = data;
	}
}

////////////////////////////////////////////////////////////////////////////////

export type RequestOptions = Omit<RequestInit, "body"> & {
	body?: unknown;
};

type MethodRequestOptions = Omit<RequestOptions, "method">;

/**
 * Checks whether a request body is already a native Fetch `BodyInit` value.
 */
function isNativeFetchBody(body: unknown): body is BodyInit {
	return (
		typeof body === "string" ||
		body instanceof FormData ||
		body instanceof URLSearchParams ||
		body instanceof Blob ||
		body instanceof ArrayBuffer ||
		ArrayBuffer.isView(body) ||
		(typeof ReadableStream !== "undefined" && body instanceof ReadableStream)
	);
}

/**
 * Parses response text as JSON, falling back to the raw string on failure.
 */
function parseResponseText(text: string): unknown {
	if (!text) return undefined;
	try {
		return JSON.parse(text);
	} catch {
		return text;
	}
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Typed `fetch` wrapper with `same-origin` credentials by default, automatic
 * JSON encoding for plain object bodies, JSON/text decoding, and `NetworkError`
 * on non-2xx responses.
 */
export async function request<T = unknown>(
	url: string | URL,
	options: RequestOptions = {},
): Promise<T> {
	const { body, headers: inputHeaders, credentials, ...rest } = options;
	const headers = new Headers(inputHeaders);
	let serializedBody: BodyInit | undefined;

	if (body !== undefined && body !== null) {
		if (isNativeFetchBody(body)) {
			serializedBody = body;
		} else {
			serializedBody = JSON.stringify(body);
			if (!headers.has("content-type")) {
				headers.set("content-type", "application/json");
			}
		}
	}

	const response = await fetch(url, {
		...rest,
		headers,
		body: serializedBody,
		credentials: credentials ?? "same-origin",
	});

	const method = rest.method?.toUpperCase();
	const hasNoBody =
		method === "HEAD" ||
		response.status === 204 ||
		response.status === 205 ||
		response.status === 304;
	const data = hasNoBody ? undefined : parseResponseText(await response.text());

	if (!response.ok) {
		const message =
			`Request failed with status ${response.status} ${response.statusText}`.trim();
		throw new NetworkError(message, response.status, response.statusText, data);
	}

	return data as T;
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Creates an HTTP method shorthand bound to the given verb.
 */
function createMethod(method: string) {
	return <T = unknown>(url: string | URL, options?: MethodRequestOptions) =>
		request<T>(url, { ...options, method });
}

request.get = createMethod("GET");
request.post = createMethod("POST");
request.put = createMethod("PUT");
request.patch = createMethod("PATCH");
request.delete = createMethod("DELETE");
request.head = createMethod("HEAD");
request.options = createMethod("OPTIONS");
