import hashlib
from functools import lru_cache

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db.models import Document, Slice
from app.engine.config import EngineConfig
from app.engine.extract import Page, extract
from app.engine.sanitize import sanitize
from app.engine.slicing import by_section, whole_page


@lru_cache(maxsize=256)
def load_page(html: str, config: EngineConfig) -> Page:
    """The page as this configuration sees it. Treat the result as read-only."""
    return sanitize(html) if config.sanitize else extract(html)


def add_document(session: Session, url: str, html: str, source: str) -> Document:
    digest = hashlib.sha256(html.encode()).hexdigest()
    existing = session.scalar(select(Document).where(Document.url == url))
    if existing:
        if existing.content_hash == digest:
            return existing
        session.execute(delete(Slice).where(Slice.document_id == existing.id))
        session.delete(existing)
        session.flush()
    page = extract(html)
    document = Document(
        url=url,
        source=source,
        title=page.title,
        published_at=page.published_at,
        content_hash=digest,
        raw_html=html,
    )
    session.add(document)
    session.flush()
    return document


def ensure_slices(session: Session, document: Document, config: EngineConfig) -> list[Slice]:
    stored = session.scalars(
        select(Slice)
        .where(Slice.document_id == document.id, Slice.variant == config.variant)
        .order_by(Slice.ordinal)
    ).all()
    if stored:
        return list(stored)

    # Drop slices an earlier version of the code made for this page.
    same_switches = f"{config.variant.partition('-')[0]}-%"
    session.execute(
        delete(Slice).where(Slice.document_id == document.id, Slice.variant.like(same_switches))
    )
    split = by_section if config.slicing else whole_page
    rows = [
        Slice(
            document_id=document.id,
            variant=config.variant,
            slice_key=piece.key,
            ordinal=piece.ordinal,
            heading=piece.heading,
            kind=piece.kind,
            text=piece.text,
            chars=len(piece.text),
            tokens_est=-(-len(piece.text) // 4),
        )
        for piece in split(document.url, load_page(document.raw_html, config).blocks)
    ]
    session.add_all(rows)
    session.flush()
    return rows
