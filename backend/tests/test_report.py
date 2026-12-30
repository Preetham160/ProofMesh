"""The one external write: approval, duplicate checks and no blind retries."""

import pytest
from sqlalchemy.orm import Session

from app.engine.index import add_document
from app.integrations.produck import ServiceError
from app.report import Reporter
from tests.fakes import FakeProduck, ran
from tests.test_services import PAGE, URL, proofmesh

ISSUE = "https://github.com/someone/project/issues/7"
NONE_FOUND = ran("GITHUB_SEARCH_ISSUES", {"data": {"total_count": 0, "items": []}})
ONE_FOUND = ran("GITHUB_SEARCH_ISSUES", {"data": {"total_count": 1, "items": [{"html_url": ISSUE}]}})
CREATED = ran("GITHUB_CREATE_AN_ISSUE", {"data": {"html_url": ISSUE}})


@pytest.fixture
def make(database_url):
    def build(**replies):
        produck = FakeProduck(**replies)
        service = proofmesh(database_url, produck, proofmesh_report_repo="someone/project")
        with Session(service.engine) as session:
            add_document(session, URL, PAGE, "corpus")
            session.commit()
        return Reporter(service), produck

    return build


def test_nothing_is_written_without_an_approval_naming_the_finding(make):
    reporter, produck = make(GITHUB_SEARCH_ISSUES=[NONE_FOUND], GITHUB_CREATE_AN_ISSUE=[CREATED])

    preview = reporter.preview(URL)
    refused = reporter.create(URL, "yes")

    assert preview["status"] == "ready"
    assert "Secret note" not in preview["draft"]["body"]
    assert refused["status"] == "approval_required"
    assert "GITHUB_CREATE_AN_ISSUE" not in produck.tools_called()


def test_an_approved_report_is_written_once_and_not_again(make):
    reporter, produck = make(GITHUB_SEARCH_ISSUES=[NONE_FOUND], GITHUB_CREATE_AN_ISSUE=[CREATED])
    fingerprint = reporter.preview(URL)["draft"]["fingerprint"]

    first = reporter.create(URL, fingerprint)
    second = reporter.create(URL, fingerprint)

    assert (first["status"], first["existing"]) == ("created", ISSUE)
    assert second["status"] == "duplicate"
    assert produck.tools_called().count("GITHUB_CREATE_AN_ISSUE") == 1


def test_an_issue_already_on_github_stops_the_write(make):
    reporter, produck = make(GITHUB_SEARCH_ISSUES=[ONE_FOUND])

    preview = reporter.preview(URL)
    answer = reporter.create(URL, preview["draft"]["fingerprint"])

    assert answer["status"] == "duplicate" and answer["existing"] == ISSUE
    assert "GITHUB_CREATE_AN_ISSUE" not in produck.tools_called()


def test_an_unclear_write_is_looked_up_and_never_retried(make):
    reporter, produck = make(
        GITHUB_SEARCH_ISSUES=[NONE_FOUND, NONE_FOUND, ONE_FOUND],
        GITHUB_CREATE_AN_ISSUE=[ServiceError("timeout", "No answer within 25s.")],
    )
    fingerprint = reporter.preview(URL)["draft"]["fingerprint"]

    answer = reporter.create(URL, fingerprint)

    assert (answer["status"], answer["existing"]) == ("created", ISSUE)
    assert produck.tools_called().count("GITHUB_CREATE_AN_ISSUE") == 1


@pytest.mark.parametrize(
    ("reply", "status"),
    [
        (["GitHub isn't connected. Call produck_connect_app"], "connect_required"),
        (ran("GITHUB_SEARCH_ISSUES", {"surprise": True}), "check_failed"),
    ],
)
def test_without_a_working_duplicate_check_there_is_no_write(make, reply, status):
    reporter, produck = make(GITHUB_SEARCH_ISSUES=[reply], GITHUB_CREATE_AN_ISSUE=[CREATED])

    preview = reporter.preview(URL)
    answer = reporter.create(URL, preview["draft"]["fingerprint"])

    assert preview["status"] == answer["status"] == status
    assert "GITHUB_CREATE_AN_ISSUE" not in produck.tools_called()


def test_a_made_up_tag_name_is_not_repeated_in_the_report(make):
    reporter, _ = make()
    url = "https://tags.example/"
    html = '<p>Text.</p><obey-this-page style="display:none">hidden words here</obey-this-page>'
    with Session(reporter.service.engine) as session:
        add_document(session, url, html, "corpus")
        session.commit()

    body = reporter.draft(url)["body"]

    assert "obey-this-page" not in body and "in element" in body
