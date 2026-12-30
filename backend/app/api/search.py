"""The theme's three calls: find, inspect and open."""

from collections.abc import Iterator
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.engine.search import SearchEngine, SliceNotFound

router = APIRouter(prefix="/v1", tags=["search"])


class FindRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    role: str | None = Field(default=None, max_length=40)
    freshness: Literal["day", "week", "month", "year", "any"] = "any"
    limit: int = Field(default=5, ge=1, le=20)


class InspectRequest(BaseModel):
    url: str = Field(min_length=1, max_length=2048)
    query: str = Field(default="", max_length=500)


class OpenRequest(BaseModel):
    url: str = Field(min_length=1, max_length=2048)
    slice_id: str = Field(min_length=1, max_length=64)


def search_engine(request: Request) -> Iterator[SearchEngine]:
    state = request.app.state
    with Session(state.engine) as session:
        yield SearchEngine(session, state.search_config, state.fetch)


@router.post("/find")
def find(body: FindRequest, search: SearchEngine = Depends(search_engine)) -> dict:
    return search.find(body.query, body.role, body.freshness, body.limit)


@router.post("/inspect")
def inspect(body: InspectRequest, search: SearchEngine = Depends(search_engine)) -> dict:
    return search.inspect(body.url, body.query)


@router.post("/open")
def open_slice(body: OpenRequest, search: SearchEngine = Depends(search_engine)) -> dict:
    try:
        return search.open(body.url, body.slice_id)
    except SliceNotFound as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
