import logging
from pathlib import Path

from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app import __version__

BACKEND_ROOT = Path(__file__).resolve().parents[2]

router = APIRouter()
logger = logging.getLogger("proofmesh.health")


def head_revision() -> str | None:
    script = ScriptDirectory.from_config(Config(BACKEND_ROOT / "alembic.ini"))
    return script.get_current_head()


@router.get("/health")
def health(request: Request) -> JSONResponse:
    database = {"reachable": False, "schema_revision": None, "search_index": False}
    try:
        with request.app.state.engine.connect() as connection:
            database["reachable"] = True
            current = MigrationContext.configure(connection).get_current_revision()
            database["schema_revision"] = current
            connection.execute(text("SELECT rowid FROM slices_fts WHERE slices_fts MATCH 'x'"))
            database["search_index"] = True
    except SQLAlchemyError:
        logger.exception("database health check failed")

    ok = database["search_index"] and database["schema_revision"] == head_revision()
    return JSONResponse(
        {"status": "ok" if ok else "unavailable", "version": __version__, "database": database},
        status_code=200 if ok else 503,
    )
