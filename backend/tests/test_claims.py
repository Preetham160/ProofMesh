"""A claim counts as quoted only if its sentence is on the page it names, as read in this run.

The streams are written by hand in the shape Claude Code prints. No agent runs.
"""

import pytest

from app import claims
from app.agent import read_stream
from tests.test_citations import URL, stream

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


def test_stored_records_leave_the_quoted_page_text_out():
    text = answer("Birch boils a litre in 2 minutes.")

    stored_answer, stored = claims.without_page_text(text, checked(text))

    assert "Birch boils a litre" not in stored_answer + str(stored)
    assert stored["claims"] == [{"url": URL, "status": "quote_found"}]


@pytest.mark.parametrize(
    "quote",
    [
        "Birch boils a litre\nin 2 minutes.",
        "Birch boils a litre in 2 minutes.\nIt has a five-year warranty.",
        "Birch boils a litre in 2 minutes.\n\nIt has a five-year warranty.",
    ],
)
def test_a_quote_that_wraps_onto_more_lines_is_left_out_of_stored_records_too(quote):
    text = answer(quote) + "\nNOTE: the page had a warning"

    stored_answer, _ = claims.without_page_text(text, checked(text))

    for words in ("boils a litre", "2 minutes", "warranty"):
        assert words not in stored_answer
    assert stored_answer.splitlines() == [
        "CLAIM: Birch is faster.",
        f"SOURCE: {URL}",
        "NOTE: the page had a warning",
    ]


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
