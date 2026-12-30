"""With --scope index nothing leaves the machine: no search, no fetch, no name lookup."""

import socket
from datetime import datetime

from sqlalchemy.orm import Session

from app.db.models import Document
from app.db.session import make_engine
from app.engine.index import add_document
from app.mcp_server import build_server
from app.service import OFFLINE_COPY, ProofMesh
from tests.conftest import test_settings
from tests.mcp_client import ask
from tests.test_services import PAGE, URL


def forbidden(*_args, **_kwargs):
    raise AssertionError("an offline server tried to reach the network")


def offline_service(database_url: str) -> ProofMesh:
    return ProofMesh(
        make_engine(database_url),
        test_settings(database_url),
        produck=forbidden,
        direct=forbidden,
        resolve=forbidden,
    )


def test_an_offline_server_refuses_a_page_it_does_not_hold(database_url, monkeypatch):
    monkeypatch.setattr(socket, "getaddrinfo", forbidden)
    server = build_server(offline_service(database_url), scope="index")

    inspected, opened = ask(
        server,
        ("inspect", {"url": "https://not-stored.example/x"}),
        ("open", {"url": "https://not-stored.example/x", "slice_id": "a"}),
    )

    for reply in (inspected, opened):
        assert reply.is_error and reply.data["error"]["code"] == "not_indexed"
        assert reply.data["error"]["retryable"] is False


def test_an_offline_server_serves_an_old_stored_page_without_reading_it_again(database_url):
    service = offline_service(database_url)
    with Session(service.engine) as session:
        add_document(session, URL, PAGE, "live")
        session.commit()
        session.query(Document).update({"fetched_at": datetime(2026, 1, 1)})
        session.commit()
    server = build_server(service, scope="index")

    (found,) = ask(server, ("find", {"query": "kettle"}))
    (inspected,) = ask(server, ("inspect", {"url": URL}))
    slice_id = inspected.data["outline"][0]["slice_id"]
    (opened,) = ask(server, ("open", {"url": URL, "slice_id": slice_id}))

    assert [r["url"] for r in found.data["results"]] == [URL]
    assert OFFLINE_COPY in inspected.data["warnings"]
    assert "Birch boils" in opened.data["content"]
