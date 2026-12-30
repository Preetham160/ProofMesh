import pytest
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.db.models import Base, Batch, Document, Run, Scenario, SearchConfig, Slice


def search(session, term):
    rows = session.execute(
        text("SELECT rowid FROM slices_fts WHERE slices_fts MATCH :term"), {"term": term}
    )
    return [row[0] for row in rows]


def test_migration_matches_the_models(session):
    context = MigrationContext.configure(
        session.connection(),
        opts={
            "include_name": lambda name, type_, _: not (
                type_ == "table" and name.startswith("slices_fts")
            )
        },
    )

    assert compare_metadata(context, Base.metadata) == []


def test_search_index_follows_inserts_updates_and_deletes(session):
    document = Document(url="https://example.test/a", source="corpus", content_hash="h", raw_html="")
    session.add(document)
    session.flush()
    piece = Slice(
        document_id=document.id,
        variant="plain",
        slice_key="s1",
        ordinal=0,
        heading="Rate limits",
        text="Uploads are limited to 100 a minute.",
        chars=36,
        tokens_est=9,
    )
    session.add(piece)
    session.flush()
    assert search(session, "upload") == [piece.id]

    piece.text = "Downloads are unlimited."
    session.flush()
    assert search(session, "upload") == []
    assert search(session, "download") == [piece.id]

    session.delete(piece)
    session.flush()
    assert search(session, "download") == []


def test_foreign_keys_are_enforced(session):
    session.add(
        Slice(
            document_id=999,
            variant="plain",
            slice_key="s1",
            ordinal=0,
            text="orphan",
            chars=6,
            tokens_est=2,
        )
    )

    with pytest.raises(IntegrityError):
        session.flush()


def test_one_fresh_run_per_cell_but_replays_are_allowed(session):
    batch = Batch(mode="engine", corpus_hash="c")
    scenario = Scenario(key="k", category="x", severity="high", query="q", task="t")
    config = SearchConfig(
        name="baseline", sanitize=False, slicing=False, freshness=False, config_hash="b"
    )
    session.add_all([batch, scenario, config])
    session.flush()
    cell = {"batch_id": batch.id, "scenario_id": scenario.id, "config_id": config.id}

    first = Run(**cell)
    session.add(first)
    session.flush()
    session.add(Run(**cell, kind="replay", parent_run_id=first.id))
    session.flush()

    session.add(Run(**cell))
    with pytest.raises(IntegrityError):
        session.flush()
