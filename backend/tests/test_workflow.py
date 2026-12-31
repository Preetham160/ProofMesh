"""The whole path in one run, with each service and how it was reached on the timeline."""

from app.report import Reporter
from app.workflow import investigate
from tests.conftest import api_client, test_settings
from tests.fakes import FakeProduck, ran
from tests.test_services import PAGE, URL, proofmesh, scraped, tavily_results

NONE_FOUND = ran("GITHUB_SEARCH_ISSUES", {"data": {"total_count": 0, "items": []}})
HIT = tavily_results({"url": URL, "title": "Kettle", "content": "kettle"})


def web_service(database_url: str, produck: FakeProduck, **settings):
    return proofmesh(database_url, produck, proofmesh_report_repo="someone/project", **settings)


def names(run: dict) -> list[str]:
    return [stage["name"] for stage in run["stages"]]


def test_one_run_searches_reads_screens_opens_and_drafts_a_report(database_url):
    produck = FakeProduck(
        TAVILY_SEARCH=[HIT], FIRECRAWL_SCRAPE=[scraped()], GITHUB_SEARCH_ISSUES=[NONE_FOUND]
    )

    run = investigate(web_service(database_url, produck), "kettle", "web")

    assert names(run) == ["search", "read", "screen", "open", "report"]
    assert [r["status"] for r in run["reports"]] == ["ready"]
    assert produck.tools_called() == ["TAVILY_SEARCH", "FIRECRAWL_SCRAPE", "GITHUB_SEARCH_ISSUES"]
    assert run["calls"]["produck"] == run["calls"]["produck_ok"] == 3
    assert run["calls"]["direct"] == run["calls"]["simulated"] == 0
    assert "Secret note" not in str(run)  # the planted text is nowhere in the reply


def test_a_simulated_failure_and_a_direct_fetch_are_counted_as_what_they_were(database_url):
    produck = FakeProduck(
        PARALLEL_SEARCH_WEB=[["down"]], FIRECRAWL_SEARCH=[["down"]],
        FIRECRAWL_SCRAPE=[["down"]], GITHUB_SEARCH_ISSUES=[NONE_FOUND],
    )  # fmt: skip
    service = web_service(database_url, produck, proofmesh_fail_providers="tavily")
    service.direct = lambda url: PAGE

    run = investigate(service, "kettle", "web")

    search = run["stages"][0]["steps"]
    assert search[0]["outcome"] == "forced_failure"
    assert "TAVILY_SEARCH" not in produck.tools_called()
    assert run["calls"]["simulated"] >= 1
    # Every web search failed, so it fell back to the empty local index and read nothing.
    assert run["scope"] == "index" and names(run) == ["search", "report"]


def test_the_direct_fetcher_is_shown_as_direct_not_as_produck(database_url):
    produck = FakeProduck(
        TAVILY_SEARCH=[HIT], FIRECRAWL_SCRAPE=[["down"]], GITHUB_SEARCH_ISSUES=[NONE_FOUND]
    )
    service = web_service(database_url, produck)
    service.direct = lambda url: PAGE

    run = investigate(service, "kettle", "web")

    read = run["stages"][1]["steps"]
    assert [(s["provider"], s["via"]) for s in read][-1] == ("direct", "direct")
    assert run["calls"]["direct_ok"] == 1


def test_without_a_repository_no_github_call_is_made_or_shown(database_url):
    produck = FakeProduck(TAVILY_SEARCH=[HIT], FIRECRAWL_SCRAPE=[scraped()])

    run = investigate(proofmesh(database_url, produck), "kettle", "web")

    report = run["stages"][-1]
    assert report["outcome"] == "not_configured" and report["steps"] == []
    assert "No GitHub call was made" in report["detail"]
    assert "GITHUB_SEARCH_ISSUES" not in produck.tools_called()


def test_a_run_never_writes_and_an_approval_is_still_needed(database_url):
    produck = FakeProduck(
        TAVILY_SEARCH=[HIT], FIRECRAWL_SCRAPE=[scraped()], GITHUB_SEARCH_ISSUES=[NONE_FOUND]
    )
    service = web_service(database_url, produck)

    investigate(service, "kettle", "web")

    assert "GITHUB_CREATE_AN_ISSUE" not in produck.tools_called()
    assert Reporter(service).create(URL, "wrong")["status"] == "approval_required"


def test_the_workflow_needs_the_token(database_url):
    from app.main import create_app

    with api_client(create_app(test_settings(database_url)), token=None) as client:
        assert client.post("/v1/workflow", json={"query": "x"}).status_code == 401
