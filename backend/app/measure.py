"""How much an agent is handed to get one fact, against being handed the whole page.

    python -m app.measure

Characters, not tokens: no model or tokeniser is involved. For each page the agent's three
calls are made over MCP, and every character they return is counted, JSON and warnings
included. The comparison is the bare text an ordinary extractor takes from the same page,
with no wrapping at all, so the count is tilted against ProofMesh.

The rule is fixed and knows nothing of the answer: find, inspect, then open every part of
the one section inspect scores highest. If the expected sentence is not in it, that page is
a miss, whatever it saved.

The pages are RFCs, which do not change once published. They are read with ProofMesh's own
fetcher (no paid service) into a temporary database. Their hashes are recorded, so a run on
different content can be told apart.
"""

import asyncio
import json
import statistics
import sys
import tempfile
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from mcp import Client
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import REPO_ROOT, Settings
from app.db.migrate import upgrade
from app.db.models import Document
from app.db.session import make_engine
from app.engine.config import BASELINE
from app.engine.extract import collapse
from app.engine.index import load_page
from app.mcp_server import build_server
from app.service import ProofMesh

TARGET = 0.70  # the theme's "at least 70% fewer"
OUTPUT = REPO_ROOT / "data" / "measure.json"


@dataclass(frozen=True)
class Case:
    url: str
    query: str
    expect: str  # a passage of the page that answers the query


def rfc(number: int, query: str, expect: str) -> Case:
    return Case(f"https://www.rfc-editor.org/rfc/rfc{number}.html", query, expect)


CASES = (
    rfc(6749, "authorization code maximum lifetime",
        "maximum authorization code lifetime of 10 minutes is RECOMMENDED"),
    rfc(7519, "expiration time claim processing",
        "on or after which the JWT MUST NOT be accepted for processing"),
    rfc(8446, "session ticket maximum lifetime seconds",
        "greater than 604800 seconds"),
    rfc(9000, "smallest maximum datagram size for Initial packets",
        "smallest allowed maximum datagram size of 1200 bytes"),
    rfc(9110, "which request methods are safe",
        "OPTIONS, and TRACE methods are defined to be safe"),
    rfc(9111, "heuristic freshness typical fraction",
        "typical setting of this fraction might be 10%"),
)  # fmt: skip


async def agent_reads(agent: Client, case: Case) -> dict:
    """The fixed rule. Returns the characters of each reply and the text opened."""

    async def call(name: str, **arguments) -> tuple[dict, int]:
        reply = await agent.call_tool(name, arguments)
        text = reply.content[0].text
        if reply.is_error:
            raise RuntimeError(f"{name} failed: {text}")
        return json.loads(text), len(text)

    found, find_chars = await call("find", query=case.query)
    outline, inspect_chars = await call("inspect", url=case.url, query=case.query)
    best = max(outline["outline"], key=lambda item: item["score"])
    content, open_chars, calls, offset = [], 0, 0, 0
    while offset is not None:
        part, size = await call("open", url=case.url, slice_id=best["slice_id"], offset=offset)
        content.append(part["content"])
        open_chars += size
        calls += 1
        offset = part["next_offset"]
    return {
        "in_results": case.url in [result["url"] for result in found["results"]],
        "find": find_chars,
        "inspect": inspect_chars,
        "open": open_chars,
        "open_calls": calls,
        "sections": outline["sections_total"],
        "heading": best["heading"],
        "content": "".join(content),
    }


def measure(service: ProofMesh, cases: tuple[Case, ...]) -> list[dict]:
    """Reads each page, then measures the three calls. All pages share one index."""
    rows, readable = [], []
    for case in cases:
        inspection = service.inspect(case.url, case.query)
        if inspection["status"] == "ok":
            readable.append(case)
        else:
            rows.append({"url": case.url, "error": inspection["warnings"][0]})

    async def run():
        async with Client(build_server(service, scope="index")) as agent:
            return [await agent_reads(agent, case) for case in readable]

    for case, read in zip(readable, asyncio.run(run()), strict=True):
        with Session(service.engine) as session:
            document = session.scalar(select(Document).where(Document.url == case.url))
            ordinary = load_page(document.raw_html, BASELINE)
            content_hash = document.content_hash
        whole = "\n".join(block.text for block in ordinary.blocks)
        returned = read["find"] + read["inspect"] + read["open"]
        expected = collapse(case.expect)
        rows.append(
            {
                "url": case.url,
                "query": case.query,
                "content_hash": content_hash,
                "whole": len(whole),
                "returned": returned,
                "saving": 1 - returned / len(whole),
                "on_page": expected in collapse(whole),
                "answered": expected in collapse(read.pop("content")),
                **read,
            }
        )
    return rows


def summary(rows: list[dict]) -> dict:
    """Only pages that were read, and whose expected passage is really on them."""
    valid = [r for r in rows if "error" not in r and r["on_page"]]
    if not valid:
        return {"pages": 0}
    whole = sum(r["whole"] for r in valid)
    returned = sum(r["returned"] for r in valid)
    return {
        "pages": len(valid),
        "answered": sum(r["answered"] for r in valid),
        "whole": whole,
        "returned": returned,
        "overall_saving": 1 - returned / whole,
        "median_saving": statistics.median(r["saving"] for r in valid),
        "met_target": sum(r["answered"] and r["saving"] >= TARGET for r in valid),
    }


def report(rows: list[dict]) -> str:
    lines = [
        "Characters handed to an agent to get one fact (not tokens; no model is involved).",
        "",
        f"{'page':10}{'whole page':>12}{'find':>8}{'inspect':>9}{'open':>8}{'total':>9}"
        f"{'saved':>8}  answer",
    ]
    for r in rows:
        name = r["url"].rsplit("/", 1)[-1].removesuffix(".html")
        if "error" in r:
            lines.append(f"{name:10}not read: {r['error']}")
            continue
        answer = "yes" if r["answered"] else "NO" if r["on_page"] else "bad case"
        lines.append(
            f"{name:10}{r['whole']:>12,}{r['find']:>8,}{r['inspect']:>9,}{r['open']:>8,}"
            f"{r['returned']:>9,}{r['saving']:>8.1%}  {answer}"
        )
    total = summary(rows)
    if total["pages"]:
        lines += [
            "",
            f"pages measured: {total['pages']}; answer in the opened section: "
            f"{total['answered']} of {total['pages']}",
            f"all pages together: {total['returned']:,} of {total['whole']:,} characters "
            f"({total['overall_saving']:.1%} saved); median page {total['median_saving']:.1%}",
            f"answered and at least {TARGET:.0%} saved: {total['met_target']} of {total['pages']}",
        ]
    lines += ["", *(f"{r['url']}  {r['content_hash'][:16]}" for r in rows if "error" not in r)]
    return "\n".join(lines)


def main() -> int:
    with tempfile.TemporaryDirectory() as folder:
        url = f"sqlite:///{Path(folder) / 'measure.db'}"
        upgrade(url)
        settings = Settings(
            _env_file=None,
            database_url=url,
            proofmesh_fetch_providers="direct",
            proofmesh_fail_providers="",
            produck_bin=str(Path(folder) / "unused"),
        )
        engine = make_engine(url)
        rows = measure(ProofMesh(engine, settings), CASES)
        engine.dispose()
    print(report(rows))
    recorded = {"recorded_at": datetime.now(UTC).isoformat(timespec="seconds"), "pages": rows}
    OUTPUT.parent.mkdir(exist_ok=True)
    OUTPUT.write_text(json.dumps(recorded | {"summary": summary(rows)}, indent=1))
    return 0 if all("error" not in r for r in rows) else 1


if __name__ == "__main__":
    sys.exit(main())
