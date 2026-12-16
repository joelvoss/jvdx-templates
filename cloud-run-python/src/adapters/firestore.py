import inspect
import logging
import uuid
from typing import Any, cast

from google.api_core.exceptions import NotFound
from google.cloud import firestore
from pydantic import BaseModel

# //////////////////////////////////////////////////////////////////////////////


FirestoreClient = firestore.AsyncClient
logger = logging.getLogger("app")


# //////////////////////////////////////////////////////////////////////////////


def init_client() -> FirestoreClient:
    """Initialize the shared Firestore client for the application lifecycle."""
    return firestore.AsyncClient()


async def close_client(client: FirestoreClient) -> None:
    """Close the shared Firestore client during application shutdown."""
    result = cast(Any, client).close()
    if inspect.isawaitable(result):
        await result


# //////////////////////////////////////////////////////////////////////////////


class Book(BaseModel):
    """Stored book record."""

    id: str
    title: str
    author: str


def _book_from_data(book_id: str, data: dict[str, Any] | None) -> Book:
    """Build a Book from a document ID and raw Firestore fields."""
    fields = data or {}
    return Book(
        id=book_id,
        title=fields.get("title", ""),
        author=fields.get("author", ""),
    )


# //////////////////////////////////////////////////////////////////////////////


async def list_books(client: FirestoreClient) -> list[Book]:
    """Fetch every book from the ``books`` collection."""
    logger.info("Reading books from Firestore")
    docs = client.collection("books").stream()
    books = [_book_from_data(doc.id, doc.to_dict()) async for doc in docs]
    logger.info("Read %d books from Firestore", len(books))
    return books


async def get_book(client: FirestoreClient, book_id: str) -> Book:
    """Retrieve a book by its ID.

    Raises:
        LookupError: If no book with the given ID exists.
    """
    logger.info("Reading book %s from Firestore", book_id)
    doc = await client.collection("books").document(book_id).get()
    if not doc.exists:
        logger.warning("Book %s missing in Firestore", book_id)
        raise LookupError(f"Book with ID '{book_id}' not found")
    logger.info("Read book %s from Firestore", book_id)
    return _book_from_data(doc.id, doc.to_dict())


async def create_book(client: FirestoreClient, *, title: str, author: str) -> Book:
    """Create and persist a new book record with a generated UUID."""
    book = Book(id=str(uuid.uuid4()), title=title, author=author)
    logger.info("Writing book %s to Firestore", book.id)
    await client.document("books", book.id).set(book.model_dump())
    logger.info("Wrote book %s to Firestore", book.id)
    return book


async def update_book(
    client: FirestoreClient, book_id: str, updates: dict[str, str]
) -> None:
    """Apply supplied field updates to an existing book.

    Raises:
        LookupError: If no book with the given ID exists.
    """
    logger.info("Updating book %s in Firestore", book_id)
    try:
        await client.document("books", book_id).update(updates)
    except NotFound:
        logger.warning("Book %s missing in Firestore", book_id)
        raise LookupError(f"Book with ID '{book_id}' not found")
    logger.info("Updated book %s in Firestore", book_id)


async def delete_book(client: FirestoreClient, book_id: str) -> None:
    """Delete a book record from Firestore."""
    logger.info("Deleting book %s from Firestore", book_id)
    await client.document("books", book_id).delete()
    logger.info("Deleted book %s from Firestore", book_id)
