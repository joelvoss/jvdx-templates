import {
	context,
	isValidSpanId,
	isValidTraceId,
	propagation,
	SpanKind,
	SpanStatusCode,
	trace,
	TraceFlags,
} from '@opentelemetry/api';
import type {
	Attributes,
	Exception,
	Span,
	SpanContext,
} from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import {
	CompositePropagator,
	W3CBaggagePropagator,
	W3CTraceContextPropagator,
} from '@opentelemetry/core';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
	BatchSpanProcessor,
	ConsoleSpanExporter,
	NoopSpanProcessor,
	ParentBasedSampler,
	type SpanProcessor,
	TraceIdRatioBasedSampler,
	TracerProvider,
} from '@opentelemetry/sdk-trace';
import {
	ATTR_SERVICE_NAME,
	ATTR_SERVICE_VERSION,
} from '@opentelemetry/semantic-conventions';
import {
	ATTR_CLOUD_PLATFORM,
	ATTR_CLOUD_PROVIDER,
} from '@opentelemetry/semantic-conventions/incubating';
import type { MiddlewareHandler } from 'hono';
import { routePath } from 'hono/route';

import { logger } from '~/lib/logger';

////////////////////////////////////////////////////////////////////////////////

export { context, propagation, SpanKind, SpanStatusCode, TraceFlags, trace };
export type { Attributes, Exception, Span };

export type TraceVariables = {
	span: Span;
	spanId: string;
	traceId?: string;
};

/**
 * Parses Google's legacy `X-Cloud-Trace-Context` header into an OpenTelemetry
 * span context as a fallback when W3C Trace Context headers are absent.
 */
export function parseLegacyTraceContext(
	header: string | null,
): SpanContext | undefined {
	if (!header) return;

	let match = /^([\da-f]{32})\/([0-9]+)(?:;o=([01]))?$/i.exec(header);
	if (!match) return;

	let spanIdValue = BigInt(match[2]);
	if (spanIdValue === 0n || spanIdValue > 0xffffffffffffffffn) return;

	let traceId = match[1].toLowerCase();
	let spanId = spanIdValue.toString(16).padStart(16, '0');
	if (!isValidTraceId(traceId) || !isValidSpanId(spanId)) return;

	return {
		traceId,
		spanId,
		traceFlags: match[3] === '1' ? TraceFlags.SAMPLED : TraceFlags.NONE,
		isRemote: true,
	};
}

////////////////////////////////////////////////////////////////////////////////
// OTel TracerProvider and Tracer setup

/**
 * Selects the span processor configured by `OTEL_TRACES_EXPORTER`.
 */
function createSpanProcessor(): SpanProcessor {
	let exporter = process.env.OTEL_TRACES_EXPORTER?.trim().toLowerCase();
	if (exporter === 'none') return new NoopSpanProcessor();
	if (exporter === 'console') {
		return new BatchSpanProcessor({ exporter: new ConsoleSpanExporter() });
	}
	if (exporter && exporter !== 'otlp') {
		console.warn('Unsupported OTEL_TRACES_EXPORTER; falling back to OTLP.');
	}
	// Defaults to exporting to `http://localhost:4318/v1/traces`.
	return new BatchSpanProcessor({ exporter: new OTLPTraceExporter() });
}

let traceAttributes = {
	[ATTR_SERVICE_NAME]: process.env.OTEL_SERVICE_NAME || 'cloud-run-node',
	...(process.env.K_SERVICE && {
		[ATTR_SERVICE_VERSION]: process.env.K_REVISION,
		[ATTR_CLOUD_PROVIDER]: 'gcp',
		[ATTR_CLOUD_PLATFORM]: 'gcp_cloud_run',
	}),
};

context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
propagation.setGlobalPropagator(
	new CompositePropagator({
		propagators: [new W3CTraceContextPropagator(), new W3CBaggagePropagator()],
	}),
);

let tracerProvider = new TracerProvider({
	resource: resourceFromAttributes(traceAttributes),
	sampler: new ParentBasedSampler({
		root: new TraceIdRatioBasedSampler(1),
	}),
	spanProcessors: [createSpanProcessor()],
});

trace.setGlobalTracerProvider(tracerProvider);

export const tracer = trace.getTracer(traceAttributes[ATTR_SERVICE_NAME]);

let headersGetter = {
	/**
	 * Reads a propagated trace header value.
	 */
	get: (carrier: Headers, key: string) => carrier.get(key) || undefined,
	/**
	 * Lists all header names in the carrier.
	 */
	keys: (carrier: Headers) => [...carrier.keys()],
};

////////////////////////////////////////////////////////////////////////////////

/**
 * Flushes buffered spans and shuts down the tracer provider. Call this from a
 * `SIGTERM`/`SIGINT` handler so Cloud Run shutdowns do not drop pending spans.
 */
export async function shutdownTracing() {
	await tracerProvider.shutdown();
}

////////////////////////////////////////////////////////////////////////////////

export interface TraceMiddlewareOptions {
	projectId?: string;
}

/**
 * Extracts incoming trace context, starts an HTTP server span for each
 * request, correlates Cloud Logging metadata, and records 5xx failures.
 */
export function traceMiddleware(
	options: TraceMiddlewareOptions = {},
): MiddlewareHandler<{
	Variables: TraceVariables;
}> {
	let projectId = options.projectId || process.env.GOOGLE_CLOUD_PROJECT;

	return async (c, next) => {
		let carrier = c.req.raw.headers;
		let active = context.active();
		let activeSpan = trace.getSpanContext(active);
		let requestContext = propagation.extract(active, carrier, headersGetter);
		let extractedSpan = trace.getSpanContext(requestContext);

		// Prefer W3C propagation, falling back to the legacy Google header when
		// no valid incoming W3C span context was extracted.
		if (
			!extractedSpan ||
			!trace.isSpanContextValid(extractedSpan) ||
			extractedSpan === activeSpan
		) {
			let legacySpan = parseLegacyTraceContext(
				carrier.get('X-Cloud-Trace-Context'),
			);
			if (legacySpan) {
				requestContext = trace.setSpanContext(requestContext, legacySpan);
			}
		}

		await context.with(requestContext, async () => {
			await tracer.startActiveSpan(
				// Start with the HTTP method and rename to `{method} {route}`
				// after `next()` resolves the matched route.
				c.req.method,
				{
					attributes: {
						'http.request.method': c.req.method,
						'url.path': c.req.path,
						'url.scheme':
							carrier.get('X-Forwarded-Proto') ||
							new URL(c.req.url).protocol.slice(0, -1),
					},
					kind: SpanKind.SERVER,
				},
				async (span) => {
					let spanContext = span.spanContext();
					c.set('span', span);
					c.set('spanId', spanContext.spanId);

					if (projectId) {
						let traceName = `projects/${projectId}/traces/${spanContext.traceId}`;
						c.set('traceId', traceName);
						logger.addContext({
							'logging.googleapis.com/spanId': spanContext.spanId,
							'logging.googleapis.com/trace': traceName,
							'logging.googleapis.com/trace_sampled':
								(spanContext.traceFlags & TraceFlags.SAMPLED) !== 0,
						});
					}

					try {
						await next();

						let route = routePath(c, -1);
						span.updateName(`${c.req.method} ${route}`);
						span.setAttribute('http.route', route);
						span.setAttribute('http.response.status_code', c.res.status);

						// Only 5xx server faults mark a span as errored per
						// OTel HTTP conventions; Hono exposes `onError` errors
						// on `c.error` before `next()` resolves.
						if (c.res.status >= 500) {
							span.setAttribute('error.type', String(c.res.status));
							if (c.error) span.recordException(c.error as Exception);
							span.setStatus({ code: SpanStatusCode.ERROR });
						}
					} catch (err) {
						span.recordException(err as Exception);
						span.setStatus({ code: SpanStatusCode.ERROR });
						throw err;
					} finally {
						span.end();
					}
				},
			);
		});
	};
}
