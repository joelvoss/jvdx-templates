from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from google.api_core.exceptions import NotFound

from src.adapters import firestore
from src.adapters.firestore import (
    Book,
    create_book,
    delete_book,
    get_book,
    list_books,
    update_book,
)

# Helpers


def make_doc(doc_id: str, data: dict, *, exists: bool = True) -> MagicMock:
    """Build a Firestore document snapshot mock."""
    doc = MagicMock()
    doc.id = doc_id
    doc.exists = exists
    doc.to_dict.return_value = data if exists else None
    return doc


async def async_gen(items):
    """Yield items as an async generator for collection stream mocks."""
    for item in items:
        yield item


def mock_stream(client: MagicMock, docs: list[MagicMock]) -> None:
    """Configure a client mock's books collection to stream the given documents."""
    client.collection.return_value.stream.return_value = async_gen(docs)


def make_doc_ref() -> MagicMock:
    """Build a Firestore document reference mock with async write methods."""
    ref = MagicMock()
    ref.set = AsyncMock()
    ref.update = AsyncMock()
    ref.delete = AsyncMock()
    return ref


@pytest.fixture
def mock_client() -> MagicMock:
    """Return a fresh Firestore client mock."""
    return MagicMock()


# Client lifecycle


def test_init_client_creates_async_client():
    client = MagicMock()
    with patch("src.adapters.firestore.firestore.AsyncClient", return_value=client):
        assert firestore.init_client() is client


async def test_close_client_closes_client():
    client = MagicMock()
    await firestore.close_client(client)
    client.close.assert_called_once_with()


# list_books


async def test_list_books_returns_empty_list(mock_client: MagicMock):
    mock_stream(mock_client, [])
    assert await list_books(mock_client) == []


async def test_list_books_returns_all_books(mock_client: MagicMock):
    mock_stream(
        mock_client,
        [
            make_doc("1", {"title": "Book One", "author": "Alice"}),
            make_doc("2", {"title": "Book Two", "author": "Bob"}),
        ],
    )
    assert await list_books(mock_client) == [
        Book(id="1", title="Book One", author="Alice"),
        Book(id="2", title="Book Two", author="Bob"),
    ]


async def test_list_books_uses_empty_string_for_missing_fields(mock_client: MagicMock):
    mock_stream(mock_client, [make_doc("1", {})])
    assert await list_books(mock_client) == [Book(id="1", title="", author="")]


# get_book


async def test_get_book_returns_book_when_found(mock_client: MagicMock):
    doc = make_doc("abc", {"title": "Found", "author": "Author"})
    mock_client.collection.return_value.document.return_value.get = AsyncMock(
        return_value=doc
    )
    result = await get_book(mock_client, "abc")
    assert result == Book(id="abc", title="Found", author="Author")
    mock_client.collection.return_value.document.assert_called_once_with("abc")


async def test_get_book_raises_when_missing(mock_client: MagicMock):
    doc = make_doc("missing", {}, exists=False)
    mock_client.collection.return_value.document.return_value.get = AsyncMock(
        return_value=doc
    )
    with pytest.raises(LookupError, match="missing"):
        await get_book(mock_client, "missing")


# create_book


async def test_create_book_persists_book_with_generated_id(mock_client: MagicMock):
    doc_ref = make_doc_ref()
    mock_client.document.return_value = doc_ref

    result = await create_book(mock_client, title="  My Title  ", author="My Author")

    assert result.id
    assert result.title == "  My Title  "
    assert result.author == "My Author"
    mock_client.document.assert_called_once_with("books", result.id)
    doc_ref.set.assert_called_once_with(result.model_dump())


async def test_create_book_generates_unique_ids(mock_client: MagicMock):
    doc_ref = make_doc_ref()
    mock_client.document.return_value = doc_ref

    r1 = await create_book(mock_client, title="Book", author="Author")
    r2 = await create_book(mock_client, title="Book", author="Author")
    assert r1.id != r2.id


# update_book


async def test_update_book_applies_field_updates(mock_client: MagicMock):
    doc_ref = make_doc_ref()
    mock_client.document.return_value = doc_ref

    await update_book(mock_client, "abc", {"title": "New Title"})

    mock_client.document.assert_called_once_with("books", "abc")
    doc_ref.update.assert_called_once_with({"title": "New Title"})


async def test_update_book_raises_when_missing(mock_client: MagicMock):
    doc_ref = make_doc_ref()
    doc_ref.update.side_effect = NotFound("No document to update")
    mock_client.document.return_value = doc_ref

    with pytest.raises(LookupError, match="xyz"):
        await update_book(mock_client, "xyz", {"title": "New"})


# delete_book


async def test_delete_book_calls_firestore_delete(mock_client: MagicMock):
    doc_ref = make_doc_ref()
    mock_client.document.return_value = doc_ref

    await delete_book(mock_client, "abc")

    mock_client.document.assert_called_once_with("books", "abc")
    doc_ref.delete.assert_called_once()


async def test_delete_book_succeeds_even_when_book_does_not_exist(
    mock_client: MagicMock,
):
    # delete() in Firestore is a no-op for non-existent documents.
    doc_ref = make_doc_ref()
    mock_client.document.return_value = doc_ref

    await delete_book(mock_client, "non-existent")
    doc_ref.delete.assert_called_once()
