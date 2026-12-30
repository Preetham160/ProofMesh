"""An address in an answer counts only if the tools returned that page's text in that run.

The streams here are written by hand in the shape Claude Code prints. No agent runs.
"""

import json

import pytest

from app.agent import read_stream
from app.citations import check, cited_addresses

URL = "https://shop.example/2026/05/kettle"
SECRET_TEXT = "Birch boils a litre in 2 minutes."


def opened(url: str = URL) -> tuple:
    provenance = {"content_hash": "a" * 64}
    output = {"url": url, "slice_id": "s1", "content": SECRET_TEXT, "chars": 33, "offset": 0}
    return "open", {"url": url, "slice_id": "s1"}, output | {"provenance": provenance}, False


FOUND = ("find", {"query": "q"}, {"results": [{"url": URL}]}, False)
LISTED = ("inspect", {"url": URL}, {"url": URL, "status": "ok", "outline": []}, False)
REFUSED = ("open", {"url": URL, "slice_id": "x"}, {"url": URL, "error": {}}, True)
CUT_OFF = ("open", {"url": URL, "slice_id": "s1"}, "Error: result exceeds maximum", False)


def stream(answer: str, *calls) -> str:
    events = []
    for number, (tool, arguments, output, is_error) in enumerate(calls):
        use = {"type": "tool_use", "id": f"t{number}", "name": f"mcp__proofmesh__{tool}"}
        events.append({"type": "assistant", "message": {"content": [use | {"input": arguments}]}})
        text = output if isinstance(output, str) else json.dumps(output)
        result = {"type": "tool_result", "tool_use_id": f"t{number}", "is_error": is_error}
        content = [{"type": "text", "text": text}]
        events.append({"type": "user", "message": {"content": [result | {"content": content}]}})
    events.append({"type": "result", "is_error": False, "result": answer})
    return "\n".join(json.dumps(event) for event in events)


def test_a_page_that_was_opened_is_traced_to_the_sections_returned():
    run = read_stream(stream(f"Birch is faster. Source: {URL}.", FOUND, LISTED, opened()))

    citations = run["citations"]
    assert citations["status"] == "verified" and citations["claims_checked"] is False
    (cited,) = citations["cited"]
    assert (cited["url"], cited["level"]) == (URL, "opened")
    assert cited["sections"] == [
        {"slice_id": "s1", "offset": 0, "chars": 33, "content_hash": "a" * 64}
    ]


@pytest.mark.parametrize(
    ("calls", "level"),
    [
        ((), "not_returned"),
        ((FOUND,), "search_result_only"),
        ((FOUND, LISTED), "outline_only"),
        ((FOUND, LISTED, REFUSED), "outline_only"),
        ((FOUND, CUT_OFF), "search_result_only"),
    ],
)
def test_a_page_that_was_never_read_is_not_verified(calls, level):
    citations = read_stream(stream(f"See {URL}", *calls))["citations"]

    assert citations["status"] == "unverified"
    assert citations["cited"][0]["level"] == level


def test_one_unread_address_spoils_an_otherwise_good_answer():
    answer = f"From {URL} and https://invented.example/kettles"

    citations = read_stream(stream(answer, opened()))["citations"]

    assert citations["status"] == "unverified"
    assert [c["level"] for c in citations["cited"]] == ["opened", "not_returned"]


@pytest.mark.parametrize(
    "written",
    [
        f"**{URL}**.",
        f"[the test]({URL})",
        f"({URL}/)",
        "shop.example/2026/05/kettle, which says so",
        f"{URL}#times",
    ],
)
def test_common_ways_of_writing_an_address_are_recognised(written):
    assert check(written, [{"tool": "open", "is_error": False, "output": opened()[2]}])[
        "status"
    ] == "verified"


def test_an_answer_without_an_address_is_reported_as_uncited():
    assert read_stream(stream("Birch is faster.", opened()))["citations"]["status"] == "no_citation"
    assert cited_addresses("It runs on node.js and the site is shop.example.") == []


def test_the_record_of_a_run_holds_no_page_text():
    run = read_stream(stream(f"See {URL}", opened()))

    assert SECRET_TEXT not in json.dumps(run)
