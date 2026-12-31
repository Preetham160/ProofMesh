"""A claim counts as quoted only if its sentence is on the page it names, as read in this run.

The streams are written by hand in the shape Claude Code prints. No agent runs.
"""

import json
from types import SimpleNamespace

import pytest
from sqlalchemy.orm import Session

from app import agent, claims
from app.agent import read_stream
from app.db.models import Operation
from tests.fakes import FakeProduck
from tests.test_citations import URL, stream
from tests.test_services import proofmesh

SECTION = (
    "Aster boils a litre in 3 minutes.\n"
    "The Birch kettle is not recommended for camping use.\n"
    "Birch boils a litre in 2 minutes. It has a five-year warranty."
)


def opened(content: str = SECTION, offset: int = 0, warnings: list | None = None) -> tuple:
    output = {"url": URL, "slice_id": "s1", "content": content, "offset": offset}
    return "open", {"url": URL}, output | {"warnings": warnings or []}, False


def answer(quote: str, url: str = URL) -> str:
    return f"CLAIM: Birch is faster.\nQUOTE: {quote}\nSOURCE: {url}"


def checked(text: str, *calls) -> dict:
    return read_stream(stream(text, *(calls or (opened(),))))["claims"]


@pytest.mark.parametrize(
    "quote",
    [
        "Birch boils a litre in 2 minutes.",
        '"Birch boils a litre in 2 minutes."',
        "“Birch boils a litre in 2 minutes”",
        "Birch   boils a litre in 2 minutes.",
        "Birch boils a litre in 2 minutes. It has a five-year warranty.",
        "It has a five-year warranty.",
    ],
)
def test_a_whole_sentence_from_an_opened_section_is_found(quote):
    result = checked(answer(quote))

    assert result["status"] == "all_quoted" and result["support_checked"] is False
    assert result["claims"][0]["status"] == "quote_found"


@pytest.mark.parametrize(
    "quote",
    [
        "Birch boils a litre in 1 minute.",  # altered
        "Birch is the fastest kettle ever made.",  # invented
        "recommended for camping use.",  # cuts away "not"
        "The Birch kettle is not recommended",  # cut short
        "boils a litre in 2 minutes.",  # starts mid-sentence
        "minutes. The Birch kettle is not recommended for camping use.",
    ],
)
def test_altered_invented_or_clipped_quotes_are_not_found(quote):
    result = checked(answer(quote))

    assert result["status"] == "some_unbacked"
    assert result["claims"][0]["status"] == "quote_not_found"


@pytest.mark.parametrize(
    ("text", "status"),
    [
        (answer("Birch boils."), "quote_too_short"),
        (answer("Birch boils a litre in 2 minutes.", "https://other.example/x"),
         "source_not_opened"),
        (f"CLAIM: Birch is faster.\nSOURCE: {URL}", "no_quote"),
        ("CLAIM: Birch is faster.\nQUOTE: Birch boils a litre in 2 minutes.", "no_source"),
    ],
)  # fmt: skip
def test_a_claim_missing_what_would_back_it_says_why(text, status):
    assert checked(text)["claims"][0]["status"] == status


def test_a_sentence_split_between_two_parts_is_still_found():
    first, second = SECTION[:120], SECTION[120:]

    result = checked(
        answer("Birch boils a litre in 2 minutes."), opened(first), opened(second, 120)
    )

    assert result["claims"][0]["status"] == "quote_found"


def test_text_outside_a_claim_is_kept_apart_and_spoils_a_clean_result():
    text = answer("Birch boils a litre in 2 minutes.") + "\n\nAlso, buy the Aster.\nNOTE: warned"

    result = checked(text)

    assert result["status"] == "some_unbacked"
    assert result["other"] == ["Also, buy the Aster."] and result["notes"] == ["warned"]


def test_an_answer_in_no_known_form_backs_nothing():
    assert checked("Birch is faster.")["status"] == "no_claims"


def test_a_quote_from_a_section_with_a_warning_says_so():
    warned = opened(warnings=["This section quotes an instruction aimed at an AI."])

    result = checked(answer("Birch boils a litre in 2 minutes."), warned)

    assert result["claims"][0]["section_warned"] is True


KEYS = "Never send keys in the address, e.g. the old key format still works for testing only."


@pytest.mark.parametrize(
    "quote",
    [
        "the old key format still works for testing only.",  # drops "Never send keys ..."
        "Never send keys in the address, e.g.",  # stops at the abbreviation
        "Never send keys in the address, e.g",
    ],
)
def test_an_abbreviation_does_not_end_a_sentence(quote):
    result = checked(answer(quote), opened(KEYS))

    assert result["claims"][0]["status"] == "quote_not_found"


@pytest.mark.parametrize(
    ("page", "quote"),
    [
        (KEYS, KEYS),
        ("Use a short key, i.e. under ten characters.", "Use a short key, i.e. under ten characters."),
        ("Bring cups, plates, etc. The venue has tables.", "The venue has tables."),
        ("Keys expire daily. Rotate them in the settings.", "Rotate them in the settings."),
    ],
)  # fmt: skip
def test_a_whole_sentence_next_to_an_abbreviation_is_still_found(page, quote):
    result = checked(answer(quote), opened(page))

    assert result["claims"][0]["status"] == "quote_found"


def stored_record(database_url, monkeypatch, text: str, *calls) -> tuple[dict, list]:
    """Runs the demonstration agent on a hand-written stream: its reply, and the database row."""
    stdout = stream(text, *(calls or (opened(),)))
    monkeypatch.setattr(agent.shutil, "which", lambda name: "claude")
    monkeypatch.setattr(
        agent.subprocess, "run", lambda *a, **k: SimpleNamespace(stdout=stdout, stderr="")
    )
    service = proofmesh(database_url, FakeProduck())
    run = agent.run_agent(service, "which is faster?", "index")
    with Session(service.engine) as session:
        row = session.get(Operation, run["operation_id"])
        return run, [row.request, row.steps, row.summary]


@pytest.mark.parametrize(
    "rest",
    [
        "Note: SECRET of the page.",
        "Source: SECRET of the page.",
        "Claim: SECRET of the page.",
        "Source: https://elsewhere.example/SECRET",
        "note: SECRET of the page.",
        "- Note: SECRET of the page.",
        "\nNote: SECRET of the page.",
        "Note: a first line.\nand SECRET on a second.",
        "SECRET with no label.",
        "\nSECRET after a blank line.",
    ],
)
def test_no_line_of_a_wrapped_quote_reaches_the_database(database_url, monkeypatch, rest):
    page = f"Keep the receipt for one year.\n{rest}"

    run, row = stored_record(database_url, monkeypatch, answer(page), opened(page))

    assert "SECRET" not in json.dumps(row) and "receipt" not in json.dumps(row)
    assert "SECRET" in run["answer"]  # the reply to the person is not changed


def test_a_quote_label_the_parser_does_not_know_is_not_stored_either(database_url, monkeypatch):
    text = f"CLAIM: Birch is faster.\n**QUOTE**: SECRET words of the page.\nSOURCE: {URL}"

    _, row = stored_record(database_url, monkeypatch, text)

    assert "SECRET" not in json.dumps(row)


def test_the_record_keeps_statuses_and_the_addresses_the_run_opened(database_url, monkeypatch):
    text = answer("Birch boils a litre in 2 minutes.", URL + "#SECRET")

    run, (request, _, summary) = stored_record(database_url, monkeypatch, text)

    assert request["question"] == "which is faster?" and summary["answer"] is None
    assert summary["claims"] == {
        "status": "all_quoted", "claims": [{"url": URL, "status": "quote_found"}]
    }  # fmt: skip
    assert [(c["url"], c["level"]) for c in summary["citations"]["cited"]] == [(URL, "opened")]
    assert "SECRET" not in json.dumps(summary)
    assert run["claims"]["claims"][0]["quote"] == "Birch boils a litre in 2 minutes."
