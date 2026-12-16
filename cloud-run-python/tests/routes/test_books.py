"""
Integration-style tests. Firestore adapter functions are mocked so each test
exercises the HTTP layer in isolation.
"""

from unittest.mock import AsyncMock, patch

import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError

from src.adapters.firestore import Book
from src.lib.cache_control import NO_CACHE_HEADER
from src.lib.secure_headers import SECURITY_HEADERS
from src.routes.books import UpdateBook
from src.runtime import create_runtime
from src.settings import Settings

PROD_CACHE_HEADER = "public, max-age=300, s-maxage=600, stale-while-revalidate"

# GET /


async def test_health_check_returns_ok_without_querying_firestore(
    async_client, mock_firestore_client
):
    response = await async_client.get("/")
    assert response.status_code == 200
    assert response.json() == {"message": "ok"}
    assert mock_firestore_client.method_calls == []


# GET /v1/books


async def test_list_books_returns_empty_list(async_client):
    with patch(
        "src.adapters.firestore.list_books",
        new=AsyncMock(return_value=[]),
    ):
        response = await async_client.get("/v1/books")
    assert response.status_code == 200
    assert response.headers.get("cache-control") == NO_CACHE_HEADER
    assert response.json() == {"books": [], "total": 0}


async def test_list_books_returns_all_books(async_client):
    books = [
        Book(id="1", title="Book One", author="Alice"),
        Book(id="2", title="Book Two", author="Bob"),
    ]
    with patch(
        "src.adapters.firestore.list_books",
        new=AsyncMock(return_value=books),
    ):
        response = await async_client.get("/v1/books")
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 2
    assert body["books"][0]["id"] == "1"
    assert body["books"][1]["title"] == "Book Two"


# POST /v1/books


async def test_create_book_returns_ok(async_client):
    new_book = Book(id="new-id", title="New Book", author="New Author")
    with patch(
        "src.adapters.firestore.create_book",
        new=AsyncMock(return_value=new_book),
    ) as mock_create:
        response = await async_client.post(
            "/v1/books", json={"title": "New Book", "author": "New Author"}
        )
    assert response.status_code == 200
    assert response.json() == {"message": "ok"}
    mock_create.assert_awaited_once()


async def test_create_book_rejects_empty_body(async_client):
    response = await async_client.post("/v1/books", json={})
    assert response.status_code == 400
    assert response.json()["code"] == "VALIDATION_ERROR"


async def test_create_book_rejects_malformed_json(async_client):
    response = await async_client.post(
        "/v1/books",
        content=b"{invalid",
        headers={"content-type": "application/json"},
    )
    assert response.status_code == 400
    assert response.json() == {
        "code": "BAD_REQUEST",
        "message": "Malformed JSON in request body",
    }


# GET /v1/books/{id}


async def test_get_book_returns_book(async_client):
    book = Book(id="abc", title="Found", author="Author")
    with patch(
        "src.adapters.firestore.get_book",
        new=AsyncMock(return_value=book),
    ):
        response = await async_client.get("/v1/books/abc")
    assert response.status_code == 200
    assert response.headers.get("cache-control") == NO_CACHE_HEADER
    assert response.json() == {"id": "abc", "title": "Found", "author": "Author"}


async def test_get_book_returns_404_when_not_found(async_client):
    with patch(
        "src.adapters.firestore.get_book",
        new=AsyncMock(side_effect=LookupError("Book with ID 'missing' not found")),
    ):
        response = await async_client.get("/v1/books/missing")
    assert response.status_code == 404
    assert "cache-control" not in response.headers
    assert response.json() == {
        "code": "NOT_FOUND",
        "message": "Book with ID 'missing' not found",
    }


# Cache-Control in production


async def test_get_books_routes_set_public_cache_control_in_production(
    mock_firestore_client,
):
    prod_app = create_runtime(Settings(PYTHON_ENV="production"))
    prod_app.state.firestore_client = mock_firestore_client
    book = Book(id="abc", title="Found", author="Author")

    async with AsyncClient(
        transport=ASGITransport(app=prod_app), base_url="http://test"
    ) as client:
        with (
            patch(
                "src.adapters.firestore.list_books",
                new=AsyncMock(return_value=[book]),
            ),
            patch(
                "src.adapters.firestore.get_book",
                new=AsyncMock(return_value=book),
            ),
        ):
            list_res = await client.get("/v1/books")
            get_res = await client.get("/v1/books/abc")

    assert list_res.headers.get("cache-control") == PROD_CACHE_HEADER
    assert get_res.headers.get("cache-control") == PROD_CACHE_HEADER


# POST /v1/books/{id}


async def test_update_book_returns_ok(async_client):
    with patch(
        "src.adapters.firestore.update_book",
        new=AsyncMock(return_value=None),
    ) as mock_update:
        response = await async_client.post("/v1/books/abc", json={"title": "Updated"})
    assert response.status_code == 200
    assert response.json() == {"message": "ok"}
    mock_update.assert_awaited_once()


async def test_update_book_returns_404_when_not_found(async_client):
    with patch(
        "src.adapters.firestore.update_book",
        new=AsyncMock(side_effect=LookupError("Book with ID 'gone' not found")),
    ):
        response = await async_client.post("/v1/books/gone", json={"title": "X"})
    assert response.status_code == 404
    assert response.json() == {
        "code": "NOT_FOUND",
        "message": "Book with ID 'gone' not found",
    }


@pytest.mark.parametrize(
    "payload",
    [{}, {"title": None}, {"title": None, "author": "Bob"}],
    ids=["empty", "only_null", "explicit_null_with_valid_field"],
)
def test_update_book_model_rejects_empty_or_null_fields(payload: dict):
    with pytest.raises(ValidationError):
        UpdateBook.model_validate(payload)


async def test_update_book_rejects_empty_body(async_client):
    response = await async_client.post("/v1/books/abc", json={})
    assert response.status_code == 400
    assert response.json()["code"] == "VALIDATION_ERROR"


# DELETE /v1/books/{id}


async def test_delete_book_returns_ok(async_client):
    with patch(
        "src.adapters.firestore.delete_book",
        new=AsyncMock(return_value=None),
    ):
        response = await async_client.delete("/v1/books/abc")
    assert response.status_code == 200
    assert response.json() == {"message": "ok"}


# Security: docs endpoints disabled


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json"])
async def test_api_docs_endpoints_are_disabled(async_client, path):
    response = await async_client.get(path)
    assert response.status_code == 404


# Security: response headers


async def test_security_headers_present_on_every_response(async_client):
    with patch(
        "src.adapters.firestore.list_books",
        new=AsyncMock(return_value=[]),
    ):
        response = await async_client.get("/v1/books")
    for header, value in SECURITY_HEADERS.items():
        assert response.headers.get(header) == value, (
            f"Expected {header}: {value}, got {response.headers.get(header)!r}"
        )


async def test_x_powered_by_header_is_absent(async_client):
    response = await async_client.get("/")
    assert "x-powered-by" not in response.headers


async def test_security_headers_present_on_404_responses(async_client):
    response = await async_client.get("/does-not-exist")
    for header in SECURITY_HEADERS:
        assert header in response.headers


# Security: CORS


async def test_cors_allows_configured_origins(async_client):
    response = await async_client.get("/", headers={"Origin": "http://example.com"})
    # Default CORS_ORIGINS = ["*"] emits wildcard CORS without credentials
    assert response.headers.get("access-control-allow-origin") == "*"
    assert "access-control-allow-credentials" not in response.headers


async def test_cors_preflight_returns_200(async_client):
    response = await async_client.options(
        "/",
        headers={
            "Origin": "http://example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
