import json
import logging
import re
from contextvars import ContextVar
from typing import Any

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware

# //////////////////////////////////////////////////////////////////////////////

log_context: ContextVar[dict[str, Any] | None] = ContextVar("log_context", default=None)
trace_context: ContextVar[dict[str, Any] | None] = ContextVar(
    "trace_context", default=None
)

_TRACEPARENT_RE = re.compile(
    r"(?!ff)[0-9a-f]{2}-((?!0{32})[0-9a-f]{32})-((?!0{16})[0-9a-f]{16})-([0-9a-f]{2})"
)
# Cloud Trace legacy header format: TRACE_ID[/SPAN_ID][;o=OPTIONS].
_XCLOUD_TRACE_RE = re.compile(
    r"(?!0{32})([0-9a-f]{32})(?:/([1-9][0-9]{0,19}))?(?:;o=([01]))?",
    re.IGNORECASE,
)


class CloudLoggingFormatter(logging.Formatter):
    """Format log records as structured Google Cloud Logging JSON."""

    def __init__(self, fmt: str = "", project: str | None = None):
        """Initialize the formatter with an optional GCP project for traces."""
        super().__init__(fmt)
        self.project = project

    def format(self, record: logging.LogRecord) -> str:
        """Serialize a log record into a Cloud Logging JSON string."""
        return json.dumps(self.parse_record(record), ensure_ascii=False)

    def parse_record(self, record: logging.LogRecord) -> dict[str, Any]:
        """Build a Cloud Logging payload with severity, labels, and trace."""
        log: dict[str, Any] = {
            **(log_context.get() or {}),
            "severity": record.levelname,
            "message": record.getMessage(),
        }

        if trace_ctx := trace_context.get():
            if (
                trace_id := trace_ctx.get("trace_id")
            ) is not None and self.project is not None:
                log["logging.googleapis.com/trace"] = (
                    f"projects/{self.project}/traces/{trace_id}"
                )
            if (span_id := trace_ctx.get("span_id")) is not None:
                log["logging.googleapis.com/spanId"] = span_id
            if (sampled := trace_ctx.get("trace_sampled")) is not None:
                log["logging.googleapis.com/trace_sampled"] = sampled

        if (labels := getattr(record, "labels", None)) is not None:
            log["logging.googleapis.com/labels"] = labels

        return log


class CloudLoggingMiddleware(BaseHTTPMiddleware):
    """Populate request-local Cloud Logging and trace context from headers."""

    async def dispatch(self, request: Request, call_next: Any) -> Any:
        """Bind request-local log and trace context while handling a request."""
        log_token = log_context.set({})
        trace_id, span_id, trace_sampled = self.parse_trace_parent(
            request.headers.get("Traceparent")
        )
        if trace_id is None:
            trace_id, span_id, trace_sampled = self.parse_xcloud_trace(
                request.headers.get("X-Cloud-Trace-Context")
            )

        trace_token = trace_context.set(
            {
                "trace_id": trace_id,
                "span_id": span_id,
                "trace_sampled": trace_sampled,
            }
            if trace_id is not None
            else None
        )
        try:
            return await call_next(request)
        finally:
            trace_context.reset(trace_token)
            log_context.reset(log_token)

    @staticmethod
    def parse_trace_parent(
        header: str | None,
    ) -> tuple[str | None, str | None, bool]:
        """Parse a W3C Traceparent header into trace ID, span ID, and flag.

        Returns:
            ``(trace_id, span_id, trace_sampled)``, or ``(None, None, False)``
            if the header is missing or invalid.
        """
        match = _TRACEPARENT_RE.fullmatch(header or "")
        if not match:
            return None, None, False
        trace_id, span_id, flags = match.groups()
        return trace_id, span_id, bool(int(flags, 16) & 1)

    @staticmethod
    def parse_xcloud_trace(
        header: str | None,
    ) -> tuple[str | None, str | None, bool]:
        """Parse an X-Cloud-Trace-Context header into trace fields.

        Returns:
            ``(trace_id, span_id, trace_sampled)``, or ``(None, None, False)``
            if the header is missing or invalid.
        """
        match = _XCLOUD_TRACE_RE.fullmatch(header or "")
        if not match:
            return None, None, False
        trace_id, span_raw, sampled = match.groups()
        span_int = int(span_raw) if span_raw is not None else None
        span_id = (
            f"{span_int:016x}" if span_int is not None and span_int < 2**64 else None
        )
        return trace_id.lower(), span_id, sampled == "1"
