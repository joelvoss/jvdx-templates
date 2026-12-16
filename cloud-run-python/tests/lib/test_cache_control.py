import pytest
from fastapi import Depends, FastAPI
from httpx import ASGITransport, AsyncClient

from src.lib.cache_control import NO_CACHE_HEADER, cache_control
from src.settings import Settings


async def _get_cache_header(
    python_env: str = "production", **options: int | bool
) -> str | None:
    """Send a GET request through cache_control and return the header value."""
    app = FastAPI()
    app.state.settings = Settings(PYTHON_ENV=python_env)

    @app.get("/test", dependencies=[Depends(cache_control(**options))])
    async def endpoint() -> dict[str, str]:
        return {"message": "ok"}

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.get("/test")
    return response.headers.get("cache-control")


@pytest.mark.parametrize(
    ("python_env", "options", "expected"),
    [
        ("production", {"enabled": False}, NO_CACHE_HEADER),
        ("development", {"max_age": 100, "s_maxage": 200}, NO_CACHE_HEADER),
        (
            "production",
            {},
            "public, max-age=300, s-maxage=600, stale-while-revalidate",
        ),
        (
            "production",
            {"max_age": 100, "s_maxage": 200},
            "public, max-age=100, s-maxage=200, stale-while-revalidate",
        ),
    ],
    ids=["disabled", "development", "production_defaults", "production_custom"],
)
async def test_cache_control_header(python_env, options, expected):
    assert await _get_cache_header(python_env, **options) == expected
