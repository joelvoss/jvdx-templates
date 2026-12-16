from typing import Annotated, Self, cast

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, model_validator

from src.adapters import firestore
from src.lib.cache_control import cache_control

# //////////////////////////////////////////////////////////////////////////////

router = APIRouter(prefix="/books", tags=["books"])


class BookList(BaseModel):
    """Collection of book records and its item count."""

    books: list[firestore.Book]
    total: int


class CreateBook(BaseModel):
    """Payload for creating a book."""

    title: str
    author: str


class UpdateBook(BaseModel):
    """Payload for partially updating a book."""

    title: str | None = None
    author: str | None = None

    @model_validator(mode="after")
    def require_update(self) -> Self:
        """Ensure at least one non-null field is provided for an update."""
        for field in ("title", "author"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"Field '{field}' must be a string")
        if self.title is None and self.author is None:
            raise ValueError("At least one field (title or author) must be provided")
        return self


# //////////////////////////////////////////////////////////////////////////////


def get_client(request: Request) -> firestore.FirestoreClient:
    """Return the shared Firestore client from application state."""
    return cast(firestore.FirestoreClient, request.app.state.firestore_client)


ClientDep = Annotated[firestore.FirestoreClient, Depends(get_client)]


# //////////////////////////////////////////////////////////////////////////////


@router.get("", dependencies=[Depends(cache_control())])
async def get_books(client: ClientDep) -> BookList:
    """List all books."""
    items = await firestore.list_books(client)
    return BookList(books=items, total=len(items))


@router.post("")
async def create_book(client: ClientDep, payload: CreateBook) -> dict[str, str]:
    """Create a new book."""
    await firestore.create_book(client, title=payload.title, author=payload.author)
    return {"message": "ok"}


@router.get("/{book_id}", dependencies=[Depends(cache_control())])
async def get_book(client: ClientDep, book_id: str) -> firestore.Book:
    """Retrieve a book by ID, returning 404 if it does not exist."""
    try:
        return await firestore.get_book(client, book_id)
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/{book_id}")
async def update_book(
    client: ClientDep, book_id: str, payload: UpdateBook
) -> dict[str, str]:
    """Update supplied fields on a book, returning 404 if it does not exist."""
    try:
        await firestore.update_book(
            client, book_id, payload.model_dump(exclude_unset=True)
        )
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    return {"message": "ok"}


@router.delete("/{book_id}")
async def delete_book(client: ClientDep, book_id: str) -> dict[str, str]:
    """Delete a book by ID."""
    await firestore.delete_book(client, book_id)
    return {"message": "ok"}
