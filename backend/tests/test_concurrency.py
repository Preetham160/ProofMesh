"""Agents call tools in parallel, and the web app and MCP processes share one database."""

import asyncio
import time
from concurrent.futures import ThreadPoolExecutor

from mcp import Client
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import service as service_module
from app.db.models import Document, Slice
from app.engine.index import add_document
from app.mcp_server import build_server
from tests.fakes import FakeProduck
from tests.test_services import PAGE, URL, proofmesh, scraped


class SlowProduck(FakeProduck):
    """Holds each call open long enough for the others to arrive."""

    def run(self, tool: str, arguments: dict) -> dict:
        time.sleep(0.2)
        return super().run(tool, arguments)


def count(service, model) -> int:
    with Session(service.engine) as session:
        return session.scalar(select(func.count()).select_from(model))


def test_parallel_reads_of_one_new_page_all_succeed_and_fetch_it_once(database_url):
    produck = SlowProduck(FIRECRAWL_SCRAPE=[scraped()])
    service = proofmesh(database_url, produck)
    server = build_server(service, scope="web")

    async def six_at_once():
        async with Client(server) as agent:
            calls = [agent.call_tool("inspect", {"url": URL}) for _ in range(6)]
            return await asyncio.gather(*calls)

    replies = asyncio.run(six_at_once())

    assert [reply.is_error for reply in replies] == [False] * 6
    assert produck.tools_called() == ["FIRECRAWL_SCRAPE"]
    assert count(service, Document) == 1


def test_parallel_reads_of_a_stored_page_with_no_sections_yet_all_succeed(database_url):
    """The demonstration pages are stored unsliced, so the first readers all slice them."""
    service = proofmesh(database_url, FakeProduck())
    with Session(service.engine) as session:
        add_document(session, URL, PAGE, "corpus")
        session.commit()

    def read(number: int):
        if number % 2:
            return service.find("kettle", scope="index")["results"][0]["url"]
        return service.inspect(URL)["url"]

    with ThreadPoolExecutor(8) as pool:
        assert list(pool.map(read, range(16))) == [URL] * 16
    assert count(service, Slice) == 1


def test_a_page_stored_by_another_process_in_the_meantime_is_reused(database_url, monkeypatch):
    """A lock cannot reach another process, so the database constraint is the last guard."""
    service = proofmesh(database_url, FakeProduck(FIRECRAWL_SCRAPE=[scraped()]))
    calls = []

    def lose_the_race(session, url, html, source):
        calls.append(url)
        if len(calls) == 1:
            with Session(service.engine) as other:
                add_document(other, url, html, source)
                other.commit()
            raise IntegrityError("INSERT", {}, Exception("UNIQUE constraint failed"))
        return add_document(session, url, html, source)

    monkeypatch.setattr(service_module, "add_document", lose_the_race)

    outline = service.inspect(URL)

    assert outline["status"] == "ok" and outline["provenance"]["fetched_by"] == "firecrawl"
    assert count(service, Document) == 1
