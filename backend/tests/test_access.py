"""Who may call what: the HTTP API, the MCP server and the agent it is shown with."""

import asyncio
import json

from mcp import Client

from app.agent import command, read_stream, server_config
from app.main import create_app
from app.mcp_server import build_server
from tests.conftest import api_client, test_settings
from tests.fakes import FakeProduck
from tests.test_services import proofmesh


def test_every_v1_route_needs_the_token(database_url):
    app = create_app(test_settings(database_url))
    routes = {
        (method.upper(), path)
        for path, operations in app.openapi()["paths"].items()
        if path.startswith("/v1")
        for method in operations
    }
    assert len(routes) >= 11

    with api_client(app, token=None) as anonymous, api_client(app, token="wrong") as wrong:
        for method, path in routes:
            assert anonymous.request(method, path).status_code == 401, path
            assert wrong.request(method, path).status_code == 401, path


def test_with_no_token_configured_the_api_is_closed_not_open(database_url):
    app = create_app(test_settings(database_url, proofmesh_api_token=None))

    with api_client(app, token="anything") as client:
        assert client.post("/v1/find", json={"query": "x"}).status_code == 503
        assert client.get("/health").status_code == 200


def test_requests_for_another_host_name_are_refused(client):
    response = client.get("/health", headers={"Host": "attacker.example"})

    assert response.status_code == 400


def test_an_agent_is_offered_the_three_read_tools_and_nothing_else(database_url):
    server = build_server(proofmesh(database_url, FakeProduck()), scope="index")

    async def names_and_answer():
        async with Client(server) as agent:
            tools = [tool.name for tool in (await agent.list_tools()).tools]
            found = await agent.call_tool("find", {"query": "kettle"})
            return tools, json.loads(found.content[0].text)

    tools, found = asyncio.run(names_and_answer())

    assert sorted(tools) == ["find", "inspect", "open"]
    assert found["results"] == []
    assert found["notice"].startswith("This is text from a web page.")


def test_the_demo_agent_has_no_built_in_tools_and_no_secrets(database_url):
    settings = test_settings(database_url)

    argv = command("claude", settings, "q", "index")

    assert argv[argv.index("--tools") + 1] == ""
    assert "--strict-mcp-config" in argv
    assert "q" not in argv  # the question goes on stdin, so it cannot act as a flag
    assert "test-token" not in json.dumps(server_config(settings, "index"))


def test_the_agent_stream_is_read_into_an_answer_and_tool_calls():
    events = [
        {"type": "system", "subtype": "init", "model": "m", "tools": ["mcp__proofmesh__find"]},
        {"type": "assistant", "message": {"content": [
            {"type": "tool_use", "name": "mcp__proofmesh__find", "input": {"query": "q"}}]}},
        {"type": "result", "is_error": False, "result": "Birch.", "total_cost_usd": 0.01,
         "usage": {"input_tokens": 3, "cache_read_input_tokens": 7, "output_tokens": 2}},
    ]

    run = read_stream("\n".join(json.dumps(e) for e in events))

    assert (run["status"], run["answer"], run["input_tokens"]) == ("ok", "Birch.", 10)
    assert run["tool_calls"] == [{"tool": "find", "input": {"query": "q"}}]
