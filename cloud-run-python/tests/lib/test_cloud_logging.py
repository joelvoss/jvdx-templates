import asyncio
import json
import logging
from contextlib import contextmanager
from unittest.mock import MagicMock

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from src.lib.cloud_logging import (
    CloudLoggingFormatter,
    CloudLoggingMiddleware,
    log_context,
    trace_context,
)

# Helpers


def make_record(message: str, level: int = logging.INFO) -> logging.LogRecord:
    """Create a LogRecord ready for formatter tests."""
    return logging.LogRecord(
        name="app",
        level=level,
        pathname="",
        lineno=0,
        msg=message,
        args=(),
        exc_info=None,
    )


@contextmanager
def set_contexts(trace=None, log=None):
    """Temporarily set trace and log ContextVars for a test block."""
    trace_token = trace_context.set(trace)
    log_token = log_context.set(log)
    try:
        yield
    finally:
        trace_context.reset(trace_token)
        log_context.reset(log_token)


# CloudLoggingFormatter


def test_format_returns_json_string():
    formatter = CloudLoggingFormatter()
    parsed = json.loads(formatter.format(make_record("hello world")))
    assert parsed["message"] == "hello world"
    assert parsed["severity"] == "INFO"


@pytest.mark.parametrize(
    ("level", "expected_severity"),
    [
        (logging.DEBUG, "DEBUG"),
        (logging.INFO, "INFO"),
        (logging.WARNING, "WARNING"),
        (logging.ERROR, "ERROR"),
        (logging.CRITICAL, "CRITICAL"),
    ],
)
def test_format_maps_log_level_to_cloud_severity(level, expected_severity):
    formatter = CloudLoggingFormatter()
    parsed = json.loads(formatter.format(make_record("msg", level)))
    assert parsed["severity"] == expected_severity


def test_parse_record_includes_trace_when_project_set():
    formatter = CloudLoggingFormatter(project="my-project")
    ctx = {"trace_id": "abc123", "span_id": "span456", "trace_sampled": True}
    with set_contexts(trace=ctx, log={"request_id": "req-1"}):
        result = formatter.parse_record(make_record("msg"))

    assert result["request_id"] == "req-1"
    assert result["logging.googleapis.com/trace"] == "projects/my-project/traces/abc123"
    assert result["logging.googleapis.com/spanId"] == "span456"
    assert result["logging.googleapis.com/trace_sampled"] is True


def test_parse_record_omits_trace_path_when_no_project():
    formatter = CloudLoggingFormatter()
    ctx = {"trace_id": "abc123", "span_id": "span456", "trace_sampled": False}
    with set_contexts(trace=ctx):
        result = formatter.parse_record(make_record("msg"))

    assert "logging.googleapis.com/trace" not in result


def test_parse_record_includes_labels_when_present():
    formatter = CloudLoggingFormatter()
    record = make_record("msg")
    record.labels = {"env": "test"}  # type: ignore[attr-defined]
    with set_contexts():
        result = formatter.parse_record(record)
        formatted = json.loads(formatter.format(record))

    assert result["logging.googleapis.com/labels"] == {"env": "test"}
    assert formatted["logging.googleapis.com/labels"] == {"env": "test"}


def test_parse_record_omits_trace_fields_when_no_trace_context():
    formatter = CloudLoggingFormatter(project="proj")
    with set_contexts():
        result = formatter.parse_record(make_record("msg"))

    assert "logging.googleapis.com/trace" not in result
    assert "logging.googleapis.com/spanId" not in result
    assert "logging.googleapis.com/trace_sampled" not in result


# CloudLoggingMiddleware.parse_trace_parent


@pytest.fixture
def middleware():
    """Return a CloudLoggingMiddleware instance for parser tests."""
    return CloudLoggingMiddleware(app=MagicMock())


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        (
            "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01",
            ("0af7651916cd43dd8448eb211c80319c", "b7ad6b7169203331", True),
        ),
        (
            "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-00",
            ("0af7651916cd43dd8448eb211c80319c", "b7ad6b7169203331", False),
        ),
        (None, (None, None, False)),
        ("not-a-valid-header", (None, None, False)),
        # All-zero trace ID is invalid per the W3C Trace Context spec.
        (
            "00-00000000000000000000000000000000-b7ad6b7169203331-01",
            (None, None, False),
        ),
    ],
    ids=["valid_sampled", "not_sampled", "none", "malformed", "all_zeros_trace"],
)
def test_parse_trace_parent(middleware, header, expected):
    assert middleware.parse_trace_parent(header) == expected


# CloudLoggingMiddleware.parse_xcloud_trace


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        (
            "105445aa7843bc8bf206b12000100000/1;o=1",
            ("105445aa7843bc8bf206b12000100000", "0000000000000001", True),
        ),
        (
            "105445aa7843bc8bf206b12000100000/1;o=0",
            ("105445aa7843bc8bf206b12000100000", "0000000000000001", False),
        ),
        (None, (None, None, False)),
        # Span ID zero or non-numeric is invalid and rejected.
        ("105445aa7843bc8bf206b12000100000/0;o=1", (None, None, False)),
        ("105445aa7843bc8bf206b12000100000/abc;o=1", (None, None, False)),
    ],
    ids=["valid_sampled", "not_sampled", "none", "span_id_zero", "span_id_non_numeric"],
)
def test_parse_xcloud_trace(middleware, header, expected):
    assert middleware.parse_xcloud_trace(header) == expected


# CloudLoggingMiddleware.dispatch


@pytest.mark.parametrize(
    ("header_name", "header_value", "expected"),
    [
        (
            "Traceparent",
            "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01",
            {
                "trace_id": "0af7651916cd43dd8448eb211c80319c",
                "span_id": "b7ad6b7169203331",
                "trace_sampled": True,
            },
        ),
        (
            "X-Cloud-Trace-Context",
            "105445aa7843bc8bf206b12000100000/1;o=1",
            {
                "trace_id": "105445aa7843bc8bf206b12000100000",
                "span_id": "0000000000000001",
                "trace_sampled": True,
            },
        ),
    ],
    ids=["traceparent", "xcloud_fallback"],
)
async def test_dispatch_sets_trace_context(header_name, header_value, expected) -> None:
    captured = {}
    mw = CloudLoggingMiddleware(app=MagicMock())
    request = MagicMock()
    request.headers.get = lambda key: header_value if key == header_name else None

    async def call_next(_req):
        """Capture trace context and return a mock response."""
        captured.update(trace_context.get() or {})
        return MagicMock()

    await mw.dispatch(request, call_next)
    assert captured == expected


async def test_middleware_isolates_context_across_concurrent_requests() -> None:
    formatter = CloudLoggingFormatter(project="my-project")
    entries = []

    test_app = FastAPI()
    test_app.add_middleware(CloudLoggingMiddleware)

    @test_app.get("/slow")
    async def slow():
        """Delay briefly before recording this request's log context."""
        await asyncio.sleep(0.01)
        log_context.set({**log_context.get(), "book_id": "book-slow"})
        entries.append(json.loads(formatter.format(make_record("slow request"))))
        return {"ok": True}

    @test_app.get("/fast")
    async def fast():
        """Record this request's log context immediately."""
        await asyncio.sleep(0)
        entries.append(json.loads(formatter.format(make_record("fast request"))))
        return {"ok": True}

    @test_app.get("/untraced")
    async def untraced():
        """Record a log entry without a trace header."""
        entries.append(json.loads(formatter.format(make_record("untraced request"))))
        return {"ok": True}

    async with AsyncClient(
        transport=ASGITransport(app=test_app), base_url="http://test"
    ) as client:
        await asyncio.gather(
            client.get(
                "/slow",
                headers={
                    "Traceparent": (
                        "00-11111111111111111111111111111111-1111111111111111-01"
                    )
                },
            ),
            client.get(
                "/fast",
                headers={
                    "Traceparent": (
                        "00-22222222222222222222222222222222-2222222222222222-00"
                    )
                },
            ),
            client.get("/untraced"),
        )

    assert trace_context.get() is None
    assert {
        "book_id": "book-slow",
        "severity": "INFO",
        "message": "slow request",
        "logging.googleapis.com/trace": (
            "projects/my-project/traces/11111111111111111111111111111111"
        ),
        "logging.googleapis.com/spanId": "1111111111111111",
        "logging.googleapis.com/trace_sampled": True,
    } in entries
    assert {
        "severity": "INFO",
        "message": "fast request",
        "logging.googleapis.com/trace": (
            "projects/my-project/traces/22222222222222222222222222222222"
        ),
        "logging.googleapis.com/spanId": "2222222222222222",
        "logging.googleapis.com/trace_sampled": False,
    } in entries
    assert {
        "severity": "INFO",
        "message": "untraced request",
    } in entries
