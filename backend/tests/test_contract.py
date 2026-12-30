"""What an outside agent is told about the tools, and how every failure answers."""

import asyncio

import pytest
from mcp import Client

from app.engine.fetch import FetchError
from app.mcp_server import build_server
from tests.fakes import FakeProduck
from tests.mcp_client import ask
from tests.test_services import PAGE, URL, proofmesh, scraped


def listed_tools(server) -> dict:
    async def run():
        async with Client(server) as agent:
            return {tool.name: tool for tool in (await agent.list_tools()).tools}

    return asyncio.run(run())


@pytest.mark.parametrize("scope", ["web", "index"])
def test_every_tool_and_parameter_is_described_and_marked_read_only(database_url, scope):
    tools = listed_tools(build_server(proofmesh(database_url, FakeProduck()), scope=scope))

    assert sorted(tools) == ["find", "inspect", "open"]
    for tool in tools.values():
        assert tool.annotations.read_only_hint and not tool.annotations.destructive_hint
        assert tool.annotations.open_world_hint is (scope == "web")
        for name, schema in tool.input_schema["properties"].items():
            assert schema.get("description"), f"{tool.name}.{name}"
    find = tools["find"].input_schema["properties"]
    assert find["freshness"]["enum"] == ["day", "week", "month", "year", "any"]
    assert (find["query"]["minLength"], find["query"]["maxLength"]) == (1, 500)


@pytest.mark.parametrize(
    "arguments",
    [
        {"query": ""},
        {"query": "   "},
        {"query": "x" * 501},
        {"query": "kettle", "freshness": "yesterday"},
        {"query": "kettle", "role": "r" * 41},
        {"query": "kettle", "limit": "many"},
        {},
    ],
)
def test_bad_input_has_one_error_shape_and_spends_nothing(database_url, arguments):
    produck = FakeProduck()
    server = build_server(proofmesh(database_url, produck), scope="web")

    (reply,) = ask(server, ("find", arguments))

    assert reply.is_error
    error = reply.data["error"]
    assert (error["code"], error["retryable"]) == ("invalid_arguments", False)
    assert produck.calls == []


def test_an_unknown_tool_has_the_same_shape(database_url):
    server = build_server(proofmesh(database_url, FakeProduck()), scope="web")

    (reply,) = ask(server, ("delete_page", {}))

    assert reply.is_error and reply.data["error"]["code"] == "unknown_tool"


def test_a_crash_is_reported_without_its_details(database_url):
    service = proofmesh(database_url, FakeProduck())

    def crash(*_args, **_kwargs):
        raise RuntimeError("secret internal detail")

    service.find = crash

    (reply,) = ask(build_server(service), ("find", {"query": "kettle"}))

    assert reply.is_error
    assert reply.data["error"]["code"] == "internal_error" and reply.data["error"]["retryable"]
    assert "secret internal detail" not in reply.text


@pytest.mark.parametrize(
    ("status", "code", "retryable"),
    [(401, "login_required", False), (403, "blocked", False), (404, "unreadable", False)],
)
def test_a_sites_refusal_says_whether_trying_again_can_help(database_url, status, code, retryable):
    service = proofmesh(database_url, FakeProduck(FIRECRAWL_SCRAPE=[scraped(status=status)]))

    (reply,) = ask(build_server(service), ("inspect", {"url": URL}))

    assert reply.is_error
    assert (reply.data["error"]["code"], reply.data["error"]["retryable"]) == (code, retryable)
    assert reply.data["url"] == URL


def test_a_page_no_service_could_read_is_worth_another_try(database_url):
    (reply,) = ask(build_server(proofmesh(database_url, FakeProduck())), ("inspect", {"url": URL}))

    assert reply.data["error"]["code"] == "unreadable" and reply.data["error"]["retryable"]
    assert FetchError("blocked", "no").retryable is False


def test_an_unknown_section_is_an_error_that_says_what_to_do(database_url):
    service = proofmesh(database_url, FakeProduck(FIRECRAWL_SCRAPE=[scraped(PAGE)]))

    (reply,) = ask(build_server(service), ("open", {"url": URL, "slice_id": "nope"}))

    assert reply.is_error and reply.data["error"]["code"] == "not_found"
    assert "inspect" in reply.data["error"]["message"]
