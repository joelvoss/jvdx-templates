export class NetworkError<T = unknown> extends Error {
	status: number;
	statusText: string;
	data: T;

	constructor(message: string, status: number, statusText: string, data: T) {
		super(message);
		this.name = 'NetworkError';
		this.status = status;
		this.statusText = statusText;
		this.data = data;
	}
}

////////////////////////////////////////////////////////////////////////////////

export type RequestOptions = Omit<RequestInit, 'body'> & {
	body?: unknown;
};

type MethodRequestOptions = Omit<RequestOptions, 'method'>;

function isNativeFetchBody(body: unknown): body is BodyInit {
	return (
		typeof body === 'string' ||
		body instanceof FormData ||
		body instanceof URLSearchParams ||
		body instanceof Blob ||
		body instanceof ArrayBuffer ||
		ArrayBuffer.isView(body) ||
		(typeof ReadableStream !== 'undefined' && body instanceof ReadableStream)
	);
}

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
 * Lightweight typed `fetch` wrapper with `same-origin` credentials by default,
 * automatic JSON serialization for plain object bodies, JSON/text response
 * parsing, and `NetworkError` on non-2xx responses.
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
			if (!headers.has('content-type')) {
				headers.set('content-type', 'application/json');
			}
		}
	}

	const response = await fetch(url, {
		...rest,
		headers,
		body: serializedBody,
		credentials: credentials ?? 'same-origin',
	});

	const method = rest.method?.toUpperCase();
	const hasNoBody =
		method === 'HEAD' ||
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

request.get = <T = unknown>(
	url: string | URL,
	options?: MethodRequestOptions,
) => request<T>(url, { ...options, method: 'GET' });

request.post = <T = unknown>(
	url: string | URL,
	options?: MethodRequestOptions,
) => request<T>(url, { ...options, method: 'POST' });

request.put = <T = unknown>(
	url: string | URL,
	options?: MethodRequestOptions,
) => request<T>(url, { ...options, method: 'PUT' });

request.patch = <T = unknown>(
	url: string | URL,
	options?: MethodRequestOptions,
) => request<T>(url, { ...options, method: 'PATCH' });

request.delete = <T = unknown>(
	url: string | URL,
	options?: MethodRequestOptions,
) => request<T>(url, { ...options, method: 'DELETE' });

request.head = <T = unknown>(
	url: string | URL,
	options?: MethodRequestOptions,
) => request<T>(url, { ...options, method: 'HEAD' });

request.options = <T = unknown>(
	url: string | URL,
	options?: MethodRequestOptions,
) => request<T>(url, { ...options, method: 'OPTIONS' });
