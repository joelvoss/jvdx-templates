import type { MiddlewareHandler } from 'hono';

type CacheControlOptions =
	| {
			maxAge?: number;
			sMaxAge?: number;
	  }
	| boolean;

////////////////////////////////////////////////////////////////////////////////

/**
 * Sets the `Cache-Control` response header, disabling caching in development
 * or when `options` is `false`.
 */
export function cacheControl(
	options: CacheControlOptions = {},
): MiddlewareHandler {
	return async (c, next) => {
		let value = 'no-cache, no-store, must-revalidate';
		if (process.env.NODE_ENV !== 'development' && options !== false) {
			let { maxAge = 300, sMaxAge = 600 } = options === true ? {} : options;
			value = `public, max-age=${maxAge}, s-maxage=${sMaxAge}, stale-while-revalidate`;
		}
		c.res.headers.set('Cache-Control', value);
		await next();
	};
}
