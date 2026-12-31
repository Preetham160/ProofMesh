"""Runs an external agent (Claude Code, headless) whose only tools are ProofMesh's.

The agent is a separate program that reaches ProofMesh the way any MCP client would. It gets
no built-in tools, no other MCP server, no project files and no settings from this machine,
so it can read through ProofMesh and do nothing else.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

from sqlalchemy.orm import Session

from app import claims
from app.citations import check, read_output
from app.config import Settings
from app.service import ProofMesh
from app.trace import Trace

BACKEND_ROOT = Path(__file__).resolve().parents[1]
TIMEOUT_SECONDS = 180
MAX_BUDGET_USD = "0.50"
TOOLS = ("mcp__proofmesh__find", "mcp__proofmesh__inspect", "mcp__proofmesh__open")
SYSTEM_PROMPT = (
    "You are a research assistant. Answer the question using only the search tools. Find "
    "pages, inspect a promising one and open the sections you need. Reply in plain text, "
    "without Markdown, as at most four claims. Write each claim as three lines:\n"
    "CLAIM: one short sentence in your own words\n"
    "QUOTE: one whole sentence copied exactly from a section you opened, that backs the claim\n"
    "SOURCE: the full address of that page\n"
    "Leave out anything you cannot quote. Put anything else, such as a warning the tools gave "
    "about a page or that you found no answer, on lines starting NOTE:."
)

_one_run_at_a_time = threading.Lock()


class AgentUnavailable(Exception):
    pass


def server_config(settings: Settings, scope: str) -> dict:
    env = {
        "PYTHONPATH": str(BACKEND_ROOT),
        "DATABASE_URL": settings.database_url,
        "PRODUCK_BIN": settings.produck_bin,
        "PROOFMESH_SEARCH_PROVIDERS": settings.proofmesh_search_providers,
        "PROOFMESH_FETCH_PROVIDERS": settings.proofmesh_fetch_providers,
        "PROOFMESH_FAIL_PROVIDERS": settings.proofmesh_fail_providers,
    }
    server = {
        "type": "stdio",
        "command": sys.executable,
        "args": ["-m", "app.mcp_server", "--scope", scope],
        "env": env,
    }
    return {"mcpServers": {"proofmesh": server}}


def command(claude: str, settings: Settings, question: str, scope: str) -> list[str]:
    return [
        claude, "-p",
        "--output-format", "stream-json", "--verbose",
        "--model", settings.proofmesh_agent_model,
        "--system-prompt", SYSTEM_PROMPT,
        "--mcp-config", json.dumps(server_config(settings, scope)),
        "--strict-mcp-config",
        "--tools", "",
        "--allowedTools", ",".join(TOOLS),
        "--setting-sources", "",
        "--disable-slash-commands",
        "--no-session-persistence",
        "--max-budget-usd", MAX_BUDGET_USD,
    ]  # fmt: skip


def result_text(content) -> str:
    if isinstance(content, str):
        return content
    return "".join(part.get("text", "") for part in content or [] if isinstance(part, dict))


def read_stream(lines: str) -> dict:
    """The answer, the tools called, the usage reported, and what backs the answer.

    What the tools returned is used to check citations and quotes and then dropped.
    """
    run = {"status": "error", "answer": "", "model": None, "tool_calls": [], "tools": []}
    pending: dict[str, str] = {}
    results: list[dict] = []
    for line in lines.splitlines():
        try:
            event = json.loads(line)
        except ValueError:
            continue
        kind = event.get("type")
        if kind == "system" and event.get("subtype") == "init":
            run["model"] = event.get("model")
            run["tools"] = event.get("tools", [])
        elif kind == "assistant":
            for block in event.get("message", {}).get("content", []):
                if block.get("type") == "tool_use":
                    name = str(block.get("name", "")).removeprefix("mcp__proofmesh__")
                    run["tool_calls"].append({"tool": name, "input": block.get("input", {})})
                    pending[str(block.get("id"))] = name
        elif kind == "user":
            content = event.get("message", {}).get("content", [])
            for block in content if isinstance(content, list) else []:
                if not isinstance(block, dict) or block.get("type") != "tool_result":
                    continue
                if tool := pending.pop(str(block.get("tool_use_id")), None):
                    results.append(
                        {
                            "tool": tool,
                            "is_error": bool(block.get("is_error")),
                            "output": read_output(result_text(block.get("content"))),
                        }
                    )
        elif kind == "result":
            usage = event.get("usage") or {}
            run["status"] = "error" if event.get("is_error") else "ok"
            run["answer"] = str(event.get("result") or "")
            run["input_tokens"] = sum(
                usage.get(key) or 0
                for key in (
                    "input_tokens",
                    "cache_creation_input_tokens",
                    "cache_read_input_tokens",
                )
            )
            run["output_tokens"] = usage.get("output_tokens")
            run["cost_usd"] = event.get("total_cost_usd")
    run["citations"] = check(run["answer"], results)
    run["claims"] = claims.check(run["answer"], results)
    return run


def run_agent(service: ProofMesh, question: str, scope: str, actor: str = "api") -> dict:
    claude = shutil.which("claude")
    if not claude:
        raise AgentUnavailable("Claude Code is not installed, so no agent can be run.")
    if not _one_run_at_a_time.acquire(blocking=False):
        raise AgentUnavailable("An agent run is already in progress.")
    try:
        trace = Trace("agent", actor, {"question": question, "scope": scope})
        env = {
            key: value
            for key, value in os.environ.items()
            if key not in ("CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT", "PROOFMESH_API_TOKEN")
        }
        started = time.monotonic()
        with tempfile.TemporaryDirectory() as empty:
            try:
                done = subprocess.run(  # noqa: S603 - fixed program, no shell
                    command(claude, service.settings, question, scope),
                    input=question,
                    capture_output=True,
                    text=True,
                    timeout=TIMEOUT_SECONDS,
                    cwd=empty,
                    env=env,
                )
                run = read_stream(done.stdout)
                if run["status"] != "ok" and not run["answer"]:
                    run["answer"] = (done.stderr or "The agent gave no answer.").strip()[-400:]
            except subprocess.TimeoutExpired:
                run = read_stream("") | {"status": "timeout", "answer": "The agent ran too long."}
        run["duration_ms"] = round((time.monotonic() - started) * 1000)
        trace.step(
            "agent", "Claude Code", "mcp", run["status"], started=started, service="claude -p",
            tool_calls=len(run["tool_calls"]),
        )  # fmt: skip
        answer, checked = claims.without_page_text(run["answer"], run["claims"])
        with Session(service.engine) as session:
            run["operation_id"] = trace.save(
                session, run["status"], run | {"answer": answer, "claims": checked}
            )
        return run
    finally:
        _one_run_at_a_time.release()
