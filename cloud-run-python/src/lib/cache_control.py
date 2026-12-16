from collections.abc import Callable

from fastapi import Request, Response

from src.settings import Settings, settings

# //////////////////////////////////////////////////////////////////////////////

NO_CACHE_HEADER = "no-cache, no-store, must-revalidate"


def cache_control(
    *,
    max_age: int = 300,
    s_maxage: int = 600,
    enabled: bool = True,
) -> Callable[[Request, Response], None]:
    """Return a FastAPI dependency that sets the Cache-Control response header."""
    prod_header = (
        f"public, max-age={max_age}, s-maxage={s_maxage}, stale-while-revalidate"
    )

    def set_cache_control(request: Request, response: Response) -> None:
        active_settings: Settings = getattr(request.app.state, "settings", settings)
        response.headers["Cache-Control"] = (
            NO_CACHE_HEADER
            if active_settings.PYTHON_ENV == "development" or not enabled
            else prod_header
        )

    return set_cache_control
