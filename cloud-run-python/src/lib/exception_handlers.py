import logging
from http import HTTPStatus

from fastapi import Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

# //////////////////////////////////////////////////////////////////////////////

logger = logging.getLogger("app")


def _http_error_code(status_code: int) -> str:
    """Map an HTTP status code to its standard uppercase error code."""
    try:
        return HTTPStatus(status_code).name
    except ValueError:
        return "INTERNAL_SERVER_ERROR"


async def handle_validation_exception(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    """Log and return a 400 response with sanitized validation errors.

    Returns BAD_REQUEST for malformed JSON bodies and VALIDATION_ERROR for
    schema validation failures, stripping raw client input from logs and
    responses.
    """
    errors = exc.errors()
    if any(
        isinstance(error, dict) and error.get("type") == "json_invalid"
        for error in errors
    ):
        logger.error("Handled malformed JSON on %s", request.url.path)
        return JSONResponse(
            content={
                "code": "BAD_REQUEST",
                "message": "Malformed JSON in request body",
            },
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    summarized_errors = [
        {key: error[key] for key in ("loc", "type") if key in error}
        if isinstance(error, dict)
        else error
        for error in errors
    ]

    logger.error(
        "Handled validation error on %s: %s",
        request.url.path,
        summarized_errors,
    )
    return JSONResponse(
        content={"code": "VALIDATION_ERROR", "message": summarized_errors},
        status_code=status.HTTP_400_BAD_REQUEST,
    )


async def handle_http_exception(_: Request, exc: StarletteHTTPException) -> Response:
    """Format HTTP exceptions as JSON while preserving status and headers.

    Omits the body for bodyless HTTP status codes and skips logging 404s to
    avoid Cloud Logging noise.
    """
    if exc.status_code != status.HTTP_404_NOT_FOUND:
        logger.error("Handled HTTP error: %s", exc)
    if exc.status_code < 200 or exc.status_code in {204, 205, 304}:
        return Response(status_code=exc.status_code, headers=exc.headers)
    return JSONResponse(
        content={"code": _http_error_code(exc.status_code), "message": exc.detail},
        status_code=exc.status_code,
        headers=exc.headers,
    )


async def handle_general_exception(_: Request, exc: Exception) -> JSONResponse:
    """Log an unhandled error and return a generic 500 JSON response."""
    logger.exception("Handled server error", exc_info=exc)
    return JSONResponse(
        content={
            "code": "INTERNAL_SERVER_ERROR",
            "message": "Internal Server Error",
        },
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
