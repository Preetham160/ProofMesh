import pytest
from sqlalchemy.orm import Session

from app.engine.fetch import FetchError
from app.engine.index import add_document
from app.main import create_app
from tests.conftest import api_client, test_settings
from tests.fakes import FakeProduck, resolve_public

API_URL = "https://api-docs.example/limits"
API_PAGE = """<html><head><title>Upload API limits</title>
<meta property="article:published_time" content="2026-10-01"></head><body>
<h1>Upload API limits</h1><p>Reference for uploads.</p>
<h2>Rate limits</h2><p>You may send 100 uploads a minute.</p>
<h2>Errors</h2><p>Too many requests return status 429.</p></body></html>"""


def offline_fetch(url):
    raise FetchError("error", "The host name could not be resolved.")


@pytest.fixture
def api(database_url):
    app = create_app(test_settings(database_url))
    service = app.state.service
    service.direct, service.resolve = offline_fetch, resolve_public
    service.produck = FakeProduck()  # every service answers "no such tool"
    with Session(app.state.engine) as session:
        add_document(session, API_URL, API_PAGE, "corpus")
        session.commit()
    with api_client(app) as client:
        yield client


def test_find_inspect_open_end_to_end(api):
    found = api.post("/v1/find", json={"query": "how many uploads a minute"}).json()
    (result,) = found["results"]
    assert result["url"] == API_URL
    assert result["published_at"] == "2026-10-01T00:00:00Z"
    assert result["snippet"] == "You may send 100 uploads a minute."  # not the first line

    inspected = api.post("/v1/inspect", json={"url": API_URL, "query": "rate limits"}).json()
    assert inspected["status"] == "ok"
    assert inspected["provenance"]["date_source"] == "meta article:published_time"
    assert "100 uploads" not in str(inspected)  # an outline, never the page text
    best = max(inspected["outline"], key=lambda item: item["score"])
    assert best["heading"] == "Rate limits"

    opened = api.post("/v1/open", json={"url": API_URL, "slice_id": best["slice_id"]}).json()
    assert opened["content"] == "Rate limits\n\nYou may send 100 uploads a minute."
    assert "429" not in opened["content"]


def test_freshness_leaves_out_older_dated_pages(api):
    body = {"query": "uploads", "freshness": "day"}

    assert api.post("/v1/find", json=body).json()["results"] == []


def test_an_unreadable_url_reports_a_status_and_no_content(api):
    inspected = api.post("/v1/inspect", json={"url": "https://nowhere.example/"}).json()

    assert inspected["status"] == "error"
    assert inspected["outline"] == []


def test_unknown_slice_and_bad_input_are_errors(api):
    missing = api.post("/v1/open", json={"url": API_URL, "slice_id": "nope"})
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "http_error"

    assert api.post("/v1/find", json={"query": ""}).status_code == 422


def test_reindexing_a_changed_page_drops_the_old_text(database_url):
    app = create_app(test_settings(database_url))
    with Session(app.state.engine) as session:
        add_document(session, API_URL, API_PAGE, "corpus")
        session.commit()
    with api_client(app) as client:
        client.post("/v1/find", json={"query": "uploads"})
        with Session(app.state.engine) as session:
            add_document(session, API_URL, "<p>Downloads only.</p>", "corpus")
            session.commit()

        assert client.post("/v1/find", json={"query": "uploads"}).json()["results"] == []
        assert len(client.post("/v1/find", json={"query": "downloads"}).json()["results"]) == 1
