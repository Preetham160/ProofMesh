from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.config import Settings
from app.db.session import make_engine
from app.main import create_app

BACKEND_ROOT = Path(__file__).resolve().parents[1]
TOKEN = "test-token"


def alembic_config(url: str) -> Config:
    config = Config(BACKEND_ROOT / "alembic.ini")
    config.set_main_option("sqlalchemy.url", url)
    return config


def test_settings(database_url: str, **changes) -> Settings:
    """Settings that ignore any .env on this machine."""
    values = {"database_url": database_url, "proofmesh_api_token": TOKEN} | changes
    return Settings(_env_file=None, **values)


test_settings.__test__ = False


def api_client(app, token: str | None = TOKEN) -> TestClient:
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return TestClient(app, base_url="http://127.0.0.1", headers=headers)


@pytest.fixture
def database_url(tmp_path) -> str:
    """A fresh database, built by the real migrations."""
    url = f"sqlite:///{tmp_path / 'test.db'}"
    command.upgrade(alembic_config(url), "head")
    return url


@pytest.fixture
def session(database_url):
    engine = make_engine(database_url)
    with Session(engine) as session:
        yield session
    engine.dispose()


@pytest.fixture
def client(database_url):
    with api_client(create_app(test_settings(database_url))) as client:
        yield client
