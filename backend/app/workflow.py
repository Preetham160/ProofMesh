"""One visible run through the whole path: search, read, screen, open, report.

It calls the same find, inspect and open as everyone else and shows the steps they recorded,
so the timeline is what happened and not a script of what should have. It writes nothing
outside this machine: the report stage stops at a draft that a person has to approve.
"""

import time
from collections.abc import Iterator

from sqlalchemy.orm import Session

from app.engine.search import SliceNotFound
from app.report import Reporter
from app.service import ProofMesh
from app.trace import Trace

ACTOR = "workflow"
MAX_PAGES = 2  # pages read
MAX_CANDIDATES = 4  # results tried to get them
BUDGET_SECONDS = 150.0  # no new page is started after this


def calls(stages: list[dict]) -> dict:
    """How each external service was reached, counted from the recorded steps."""
    counts = {"produck": 0, "produck_ok": 0, "direct": 0, "direct_ok": 0, "simulated": 0}
    for step in (step for stage in stages for step in stage["steps"]):
        if step["outcome"] == "forced_failure":
            counts["simulated"] += 1
        elif step["via"] in ("produck", "direct") and step["outcome"] != "budget_exhausted":
            counts[step["via"]] += 1
            counts[f"{step['via']}_ok"] += step["outcome"] == "ok"
    return counts


def stage(name: str, outcome: str, detail: str, steps: list[dict], url: str = "") -> dict:
    return {"name": name, "url": url, "outcome": outcome, "detail": detail, "steps": steps}


def read_pages(
    service: ProofMesh, results: list[dict], query: str, deadline: float
) -> Iterator[tuple[dict, dict]]:
    """(result, inspection) for each result tried, until enough pages have been read."""
    read = 0
    for result in results[:MAX_CANDIDATES]:
        if read == MAX_PAGES or time.monotonic() > deadline:
            return
        inspection = service.inspect(result["url"], query, actor=ACTOR)
        read += inspection["status"] == "ok"
        yield result, inspection


def investigate(service: ProofMesh, query: str, scope: str = "index") -> dict:
    started = time.monotonic()
    found = service.find(query, limit=5, scope=scope, actor=ACTOR)
    results = found["results"]
    stages = [
        stage(
            "search", "ok" if results else "nothing_found",
            f"{len(results)} result(s) from the "
            f"{'live web' if found['scope'] == 'web' else 'local index'}", found["steps"],
        )
    ]  # fmt: skip
    pages = []
    for result, inspection in read_pages(service, results, query, started + BUDGET_SECONDS):
        url = result["url"]
        fetched = [s for s in inspection["steps"] if s["step"] == "fetch"]
        if inspection["status"] != "ok":
            stages.append(
                stage("read", inspection["status"], inspection["warnings"][0], fetched, url)
            )
            continue
        stages.append(stage("read", "ok", inspection["title"], fetched, url))

        security = inspection["security"] or {}
        removed = sum(security.get("removed", {}).values())
        flagged = sum(security.get("flagged", {}).values())
        screened = [s for s in inspection["steps"] if s["step"] == "screen"]
        stages.append(
            stage("screen", "ok", f"{removed} passage(s) removed, {flagged} flagged",
                  screened, url)
        )  # fmt: skip
        page = {
            "url": url,
            "title": inspection["title"],
            "source": result["source"],
            "warnings": inspection["warnings"],
            "removed": removed,
            "flagged": flagged,
            "section": None,
        }
        pages.append(page)
        if not inspection["outline"]:
            continue
        best = max(inspection["outline"], key=lambda item: item["score"])
        try:
            section = service.open(url, best["slice_id"], actor=ACTOR)
        except SliceNotFound as error:
            stages.append(stage("open", "not_found", str(error), [], url))
            continue
        page["section"] = {key: section[key] for key in ("heading", "content", "chars")}
        stages.append(
            stage("open", "ok", f"{section['heading'] or 'opening text'} ({section['chars']} "
                  "characters)", service.steps_of(section["operation_id"]), url)
        )  # fmt: skip

    reports = report_stages(service, pages, stages)
    return {
        "query": query,
        "scope": found["scope"],
        "warnings": found["warnings"],
        "stages": stages,
        "pages": pages,
        "reports": reports,
        "calls": calls(stages),
        "duration_ms": round((time.monotonic() - started) * 1000),
    }


def report_stages(service: ProofMesh, pages: list[dict], stages: list[dict]) -> list[dict]:
    """A draft for each page the screen acted on. Nothing is filed here."""
    reporter = Reporter(service)
    reports = []
    for page in pages:
        if not (page["removed"] or page["flagged"]):
            continue
        trace = Trace("report_check", ACTOR, {"url": page["url"]})
        preview = reporter.preview(page["url"], trace)
        if preview["status"] == "nothing_to_report":
            continue
        if trace.steps:
            with Session(service.engine) as session:
                trace.save(session, preview["status"], {})
        detail = preview["detail"] or "Draft ready. Nothing is filed until you approve it."
        if not trace.steps:
            detail = f"{detail} No GitHub call was made."
        stages.append(stage("report", preview["status"], detail, trace.steps, page["url"]))
        reports.append(preview | {"url": page["url"]})
    if not reports:
        stages.append(
            stage("report", "nothing_to_report",
                  "The screen acted on none of the pages read, so there is nothing to file.", [])
        )  # fmt: skip
    return reports
