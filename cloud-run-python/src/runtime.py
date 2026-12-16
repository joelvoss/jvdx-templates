from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException

from src.adapters import firestore
from src.lib.cloud_logging import CloudLoggingMiddleware
from src.lib.exception_handlers import (
    handle_general_exception,
    handle_http_exception,
    handle_validation_exception,
)
from src.lib.secure_headers import SecureHeadersMiddleware
from src.routes import books
from src.settings import Settings, settings

# Application factory kept separate from server startup (`src/main.py`) so
# tests and external ASGI servers can construct isolated FastAPI instances
# via `create_runtime()` without importing or running Uvicorn.


def create_runtime(runtime_settings: Settings | None = None) -> FastAPI:
    """Create and configure the FastAPI application.

    Args:
        runtime_settings: Optional settings overriding the defaults.

    Returns:
        The configured FastAPI application.
    """
    active_settings = runtime_settings or settings

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
        """Initialize and close the Firestore client across app lifespan."""
        app.state.firestore_client = firestore.init_client()
        try:
            yield
        finally:
            await firestore.close_client(app.state.firestore_client)

    app = FastAPI(
        title=active_settings.NAME,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        lifespan=lifespan,
        exception_handlers={
            500: handle_general_exception,
            RequestValidationError: handle_validation_exception,
            StarletteHTTPException: handle_http_exception,
        },
    )
    app.state.settings = active_settings

    app.add_middleware(CloudLoggingMiddleware)
    app.add_middleware(SecureHeadersMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=active_settings.all_cors_origins,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/", tags=["health"])
    async def health() -> dict[str, str]:
        """Return an OK healthcheck response."""
        return {"message": "ok"}

    app.include_router(books.router, prefix=active_settings.API_V1_PREFIX)

    return app
