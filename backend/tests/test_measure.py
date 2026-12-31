"""The size measurement, on a long page made here. No network."""

import json

from app.api import search as search_api
from app.main import create_app
from app.measure import Case, measure, report, summary
from tests.conftest import api_client, test_settings
from tests.fakes import FakeProduck
from tests.test_services import proofmesh

URL = "https://manual.example/kettle"
SECTIONS = "".join(
    f"<h2>Topic {i}</h2><p>{'General notes about the kettle, part ' + str(i) + '. ' * 20}</p>"
    for i in range(60)
)
PAGE = f"<html><body>{SECTIONS}<h2>Warranty</h2><p>The warranty lasts two years.</p></body></html>"


def run(database_url: str, expect: str) -> list[dict]:
    service = proofmesh(database_url, FakeProduck(), proofmesh_fetch_providers="direct")
    service.direct = lambda url: PAGE
    return measure(service, (Case(URL, "warranty lasts", expect),))


def test_every_character_returned_is_counted_and_the_answer_is_checked(database_url):
    (row,) = run(database_url, "The warranty lasts two years.")

    assert row["answered"] and row["on_page"] and row["in_results"]
    assert row["returned"] == row["find"] + row["inspect"] + row["open"]
    assert row["saving"] == 1 - row["returned"] / row["whole"]
    assert row["sections"] == 61 and row["heading"] == "Warranty"


def test_a_miss_is_reported_as_a_miss_and_cannot_meet_the_target(database_url):
    rows = run(database_url, "General notes about the kettle, part 40.")

    assert rows[0]["on_page"] and not rows[0]["answered"]
    assert summary(rows)["met_target"] == 0 and " NO" in report(rows)


def test_an_expected_passage_that_is_not_on_the_page_is_not_counted(database_url):
    rows = run(database_url, "The warranty lasts nine years.")

    assert summary(rows) == {"pages": 0} and "bad case" in report(rows)


def test_the_recorded_measurement_is_served_as_written(database_url, tmp_path, monkeypatch):
    monkeypatch.setattr(search_api, "BENCH_DIR", tmp_path)
    monkeypatch.setattr(search_api, "RECORDS_DIR", tmp_path / "none")
    app = create_app(test_settings(database_url))
    with api_client(app) as client:
        assert client.get("/v1/measure").json() == {"record": None}
        recorded = {"recorded_at": "2026-12-30T20:45:54+00:00", "pages": [], "summary": {}}
        (tmp_path / "measure.json").write_text(json.dumps(recorded))
        assert client.get("/v1/measure").json() == {"record": recorded}
    with api_client(app, token=None) as client:
        assert client.get("/v1/measure").status_code == 401
