"""Saved results: this machine's own run first, then the copy that ships with the repository."""

import json

from app.api import search as search_api
from app.main import create_app
from tests.conftest import api_client, test_settings


def write(folder, name, value):
    folder.mkdir(exist_ok=True)
    (folder / f"{name}.json").write_text(json.dumps(value))


def test_the_committed_copy_is_served_until_this_machine_has_its_own(
    database_url, tmp_path, monkeypatch
):
    local, committed = tmp_path / "data", tmp_path / "records"
    monkeypatch.setattr(search_api, "BENCH_DIR", local)
    monkeypatch.setattr(search_api, "RECORDS_DIR", committed)
    write(committed, "bench-dev", {"from": "repository"})
    write(committed, "measure", {"from": "repository"})

    with api_client(create_app(test_settings(database_url))) as client:
        assert client.get("/v1/benchmark").json() == {
            "dev": {"from": "repository"},
            "external": None,
            "holdout": None,
        }
        assert client.get("/v1/measure").json() == {"record": {"from": "repository"}}
        write(local, "bench-dev", {"from": "this machine"})
        write(local, "measure", {"from": "this machine"})
        assert client.get("/v1/benchmark").json()["dev"] == {"from": "this machine"}
        assert client.get("/v1/measure").json() == {"record": {"from": "this machine"}}


def test_the_repository_ships_no_record_for_the_independent_holdout():
    assert (search_api.RECORDS_DIR / "bench-external.json").is_file()
    assert not (search_api.RECORDS_DIR / "bench-holdout.json").exists()
