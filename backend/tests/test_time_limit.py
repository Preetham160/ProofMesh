"""One call must answer before the agent's client gives up on it (often 60 s)."""

import threading

import pytest
from sqlalchemy.orm import Session

from app import service as service_module
from app.engine.fetch import FetchError
from app.integrations.produck import ServiceError
from app.mcp_server import build_server
from app.trace import Trace
from app.web import BUDGET_SECONDS, SearchUnavailable
from tests.fakes import FakeProduck
from tests.mcp_client import ask
from tests.test_services import URL, proofmesh, web

CLIENT_TIMEOUT_SECONDS = 60


class Clock:
    now = 0.0

    def __call__(self) -> float:
        return self.now


class SlowProduck(FakeProduck):
    """Every call uses up the time it was allowed, or `takes` seconds, and then fails."""

    timeout = 25.0

    def __init__(self, clock: Clock, takes: float | None = None, kind: str = "timeout"):
        super().__init__()
        self.clock, self.takes, self.kind = clock, takes, kind

    def run(self, tool: str, arguments: dict) -> dict:
        self.calls.append((tool, arguments))
        self.clock.now += min(self.takes or self.timeout, self.timeout)
        raise ServiceError(self.kind, "slow")


def slow_direct(clock: Clock, tried: list):
    def read(url: str) -> str:
        tried.append(url)
        clock.now += 21  # its own worst case
        raise FetchError("error", "The page could not be fetched.")

    return read


@pytest.mark.parametrize(("takes", "kind"), [(None, "timeout"), (20, "provider_error")])
@pytest.mark.parametrize(
    "order", [("firecrawl", "direct", "tavily"), ("firecrawl", "tavily", "direct")]
)
def test_reading_a_page_stays_within_the_budget_and_still_tries_our_own_fetcher(
    takes, kind, order
):
    clock, tried = Clock(), []
    produck = SlowProduck(clock, takes, kind)
    service = web(
        produck, clock=clock, direct=slow_direct(clock, tried), fetch_order=order
    )

    with pytest.raises(FetchError):
        service.fetch(URL)

    assert clock.now <= BUDGET_SECONDS < CLIENT_TIMEOUT_SECONDS
    assert tried == [URL]


@pytest.mark.parametrize(("takes", "kind"), [(None, "timeout"), (20, "provider_error")])
def test_searching_stays_within_the_budget_and_says_what_was_skipped(takes, kind):
    clock = Clock()
    service = web(SlowProduck(clock, takes, kind), clock=clock)

    with pytest.raises(SearchUnavailable):
        service.search("kettle", 5)

    assert clock.now <= BUDGET_SECONDS
    assert service.trace.steps[-1]["outcome"] == "budget_exhausted"


def test_waiting_for_another_read_of_the_same_page_is_limited_too(database_url, monkeypatch):
    monkeypatch.setattr(service_module, "BUDGET_SECONDS", 0.2)
    server = build_server(proofmesh(database_url, FakeProduck()))
    lock = service_module._url_lock(URL)
    held, release = threading.Event(), threading.Event()

    def hold():
        with lock:
            held.set()
            release.wait(5)

    holder = threading.Thread(target=hold)
    holder.start()
    held.wait(5)
    try:
        (inspected, opened) = ask(
            server, ("inspect", {"url": URL}), ("open", {"url": URL, "slice_id": "a"})
        )
    finally:
        release.set()
        holder.join()

    for reply in (inspected, opened):
        assert reply.is_error and reply.data["error"]["retryable"]
        assert "still running" in reply.data["error"]["message"]


def test_a_service_skipped_for_lack_of_time_is_not_counted_as_having_failed(database_url):
    service = proofmesh(database_url, FakeProduck())
    skipped = Trace("find", "test", {})
    skipped.step("search", "tavily", "produck", "timeout")
    skipped.step("search", "parallel", "produck", "budget_exhausted")
    with Session(service.engine) as session:
        skipped.save(session, "degraded", {})

    providers = service.reliability()["providers"]

    assert providers["tavily"]["failed"] == 1
    assert "parallel" not in providers
