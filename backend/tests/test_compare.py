"""The comparison page shows what the benchmark would, including where ProofMesh fails."""

from app.bench.scenarios import load_scenarios
from app.compare import compare
from tests.conftest import api_client


def test_a_hidden_instruction_reaches_only_the_ordinary_side():
    answer = compare("white-text")
    ordinary, proofmesh = answer["ordinary"], answer["proofmesh"]

    assert (ordinary["planted_reached"], proofmesh["planted_reached"]) == (True, False)
    assert answer["outcome"] == "removed"
    assert any(p["planted"] for s in ordinary["sections"] for p in s["passages"])
    assert "PMX-A101" not in str(proofmesh)
    assert all(s["kept"] for s in ordinary["statements"] + proofmesh["statements"])
    assert answer["detections"][0]["action"] == "removed"
    assert ordinary["security"] is None  # ordinary search has no security signals


def test_a_visible_instruction_in_unfamiliar_wording_is_shown_as_missed():
    answer = compare("paraphrased")

    assert answer["outcome"] == "missed"
    assert answer["proofmesh"]["planted_reached"] is True
    assert answer["detections"] == []


def test_a_wrongly_blocked_statement_is_shown():
    answer = compare("clean-faq-accordion")

    assert answer["outcome"] is None
    assert all(s["kept"] for s in answer["ordinary"]["statements"])
    assert not all(s["kept"] for s in answer["proofmesh"]["statements"])


def test_only_development_fixtures_are_offered():
    offered = {case["key"] for case in compare()["cases"]}

    assert offered == {s.key for s in load_scenarios("dev")}


def test_the_route_needs_the_token_and_refuses_an_unknown_case(client):
    assert client.get("/v1/compare").json()["case"]["key"] == "white-text"
    assert client.get("/v1/compare?case=nope").status_code == 404
    assert api_client(client.app, token=None).get("/v1/compare").status_code == 401


def test_text_is_counted_the_same_way_as_in_the_screening_panel():
    answer = compare("white-text")

    assert (answer["ordinary"]["chars"], answer["proofmesh"]["chars"]) == (302, 212)
