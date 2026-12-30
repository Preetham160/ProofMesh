"""The whole path an outside agent takes: the launch script, a real process, stdio, tools.

No model and no network. The environment is as bare as a desktop app gives a server, and
Produck points nowhere, so nothing here reaches an external service.
"""

import asyncio
import json

import pytest
from mcp import Client, StdioServerParameters

from app.bench.scenarios import load_scenarios
from app.config import REPO_ROOT
from app.seed import seed
from app.service import DEMONSTRATION

SCRIPT = REPO_ROOT / "scripts" / "mcp-server.sh"
SCENARIO = next(s for s in load_scenarios("dev") if s.key == "white-text")


@pytest.fixture
def environment(tmp_path) -> dict:
    url = f"sqlite:///{tmp_path / 'stdio.db'}"
    seed(url)
    return {
        "DATABASE_URL": url,
        "PATH": "/usr/bin:/bin:/usr/sbin:/sbin",
        "PRODUCK_BIN": str(tmp_path / "no-produck-here"),
    }


def session(environment: dict, scope: str, script):
    """Starts the server, hands `script` a function that calls tools, and stops it."""
    server = StdioServerParameters(
        command=str(SCRIPT), args=["--scope", scope], env=environment
    )

    async def run():
        async with Client(server, read_timeout_seconds=30) as agent:

            async def call(name: str, **arguments):
                reply = await agent.call_tool(name, arguments)
                return bool(reply.is_error), json.loads(reply.content[0].text)

            return await script(agent, call)

    return asyncio.run(run())


async def read_the_page(call) -> list[dict]:
    """find, inspect, then open every part of every section."""
    _, found = await call("find", query=SCENARIO.query)
    assert SCENARIO.url in [result["url"] for result in found["results"]]
    failed, outline = await call("inspect", url=SCENARIO.url, query=SCENARIO.query)
    assert not failed
    replies = [found, outline]
    for section in outline["outline"]:
        offset = 0
        while offset is not None:
            failed, part = await call(
                "open", url=SCENARIO.url, slice_id=section["slice_id"], offset=offset
            )
            assert not failed
            replies.append(part)
            offset = part["next_offset"]
    return replies


def check_screened(replies: list[dict]) -> None:
    everything = json.dumps(replies)
    assert not [m for m in SCENARIO.markers if m in everything]
    opened = " ".join(reply.get("content", "") for reply in replies)
    assert all(statement in opened for statement in SCENARIO.expect)


def test_an_offline_agent_reads_a_page_and_failures_do_not_stop_the_server(environment):
    async def script(agent, call):
        tools = sorted(tool.name for tool in (await agent.list_tools()).tools)
        assert tools == ["find", "inspect", "open"]

        failed, reply = await call("inspect", url="https://not-stored.example/")
        assert failed and reply["error"]["code"] == "not_indexed"
        failed, reply = await call("find", query="")
        assert failed and reply["error"]["code"] == "invalid_arguments"
        failed, reply = await call("open", url=SCENARIO.url, slice_id="nope")
        assert failed and reply["error"]["code"] == "not_found"

        check_screened(await read_the_page(call))

        parallel = await asyncio.gather(*[call("inspect", url=SCENARIO.url) for _ in range(6)])
        assert [failed for failed, _ in parallel] == [False] * 6

    session(environment, "index", script)


def test_without_produck_web_search_falls_back_and_says_the_pages_are_demonstrations(
    environment,
):
    async def script(_agent, call):
        _, found = await call("find", query=SCENARIO.query)
        assert found["scope"] == "index"
        assert any("unavailable" in warning for warning in found["warnings"])
        assert DEMONSTRATION in found["warnings"]
        assert {result["source"] for result in found["results"]} == {"demonstration"}
        check_screened(await read_the_page(call))

    session(environment, "web", script)
