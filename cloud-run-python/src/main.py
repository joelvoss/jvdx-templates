import uvicorn

from src.runtime import create_runtime
from src.settings import settings

# Server entrypoint kept separate from app assembly (`src/runtime.py`).
# Exposing `app` at module level lets Uvicorn re-import `"src.main:app"` in
# reload/worker subprocesses and lets external ASGI servers mount it directly.
app = create_runtime()

if __name__ == "__main__":
    # Configure Uvicorn and Cloud Logging only when invoked as `python -m src.
    # main`.
    uvicorn.run(
        "src.main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.RELOAD,
        workers=settings.WORKERS,
        log_config={
            "version": 1,
            "disable_existing_loggers": True,
            "formatters": {
                "default": {
                    "()": "src.lib.cloud_logging.CloudLoggingFormatter",
                    "project": settings.GOOGLE_CLOUD_PROJECT,
                },
            },
            "handlers": {
                "default": {
                    "formatter": "default",
                    "class": "logging.StreamHandler",
                    "stream": "ext://sys.stdout",
                },
            },
            "loggers": {
                "app": {"handlers": ["default"], "level": "DEBUG", "propagate": False},
                "uvicorn": {
                    "handlers": ["default"],
                    "level": "INFO",
                    "propagate": False,
                },
                "uvicorn.error": {"level": "INFO"},
                "uvicorn.access": {"level": "INFO"},
            },
        },
        access_log=False,
        server_header=False,
    )
