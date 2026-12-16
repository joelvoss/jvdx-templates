import pytest
from httpx import ASGITransport, AsyncClient
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import PlainTextResponse
from starlette.routing import Route

from src.lib.secure_headers import SecureHeadersMiddleware

# Test app


def make_test_app() -> SecureHeadersMiddleware:
    """Wrap a minimal Starlette app with SecureHeadersMiddleware."""

    async def homepage(_: Request) -> PlainTextResponse:
        """Return a plain response with X-Powered-By to verify stripping."""
        return PlainTextResponse("ok", headers={"X-Powered-By": "test"})

    base = Starlette(routes=[Route("/", homepage)])
    return SecureHeadersMiddleware(base)


@pytest.fixture
async def client():
    """Yield an async client for the middleware test app."""
    app = make_test_app()
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as c:
        yield c


# Required security headers


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        ("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"),
        ("Cross-Origin-Resource-Policy", "same-origin"),
        ("Cross-Origin-Opener-Policy", "same-origin"),
        ("Origin-Agent-Cluster", "?1"),
        ("Permissions-Policy", "camera=(), microphone=(), geolocation=()"),
        ("Referrer-Policy", "no-referrer"),
        ("Strict-Transport-Security", "max-age=15552000; includeSubDomains"),
        ("X-Content-Type-Options", "nosniff"),
        ("X-DNS-Prefetch-Control", "off"),
        ("X-Download-Options", "noopen"),
        ("X-Frame-Options", "DENY"),
        ("X-Permitted-Cross-Domain-Policies", "none"),
    ],
)
async def test_security_header_is_set(client, header, expected):
    response = await client.get("/")
    assert response.headers.get(header) == expected, (
        f"Expected {header!r}: {expected!r}, got {response.headers.get(header)!r}"
    )


# Dangerous headers are removed


async def test_x_powered_by_is_removed(client):
    response = await client.get("/")
    assert "x-powered-by" not in response.headers


# Non-HTTP scopes pass through unmodified


async def test_non_http_scope_is_forwarded_without_header_injection() -> None:
    """WebSocket and lifespan scopes must not be intercepted."""
    received_scopes: list[str] = []

    async def fake_app(scope, _receive, _send):
        """Record the forwarded scope type."""
        received_scopes.append(scope["type"])

    mw = SecureHeadersMiddleware(fake_app)
    await mw({"type": "lifespan"}, object(), object())
    assert received_scopes == ["lifespan"]
