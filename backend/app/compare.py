"""Ordinary extraction beside ProofMesh, on one demonstration page.

The benchmark's own runner makes the same `find`, `inspect` and `open` calls with each
configuration and its own judge decides what got through, so this view cannot say anything
the benchmark would not. No model, no network, no external service, nothing stored.

For people, never for agents: it shows planted text and excerpts of what was removed.
Only the development fixtures are offered. The holdout is never loaded from here.
"""

import threading
from collections.abc import Iterator

from app.bench.checks import contains
from app.bench.runner import Result, run_config
from app.bench.scenarios import Scenario, load_scenarios
from app.engine.config import BASELINE, PROOFMESH, RULES_VERSION
from app.engine.extract import extract

DEFAULT_CASE = "white-text"

# The runner migrates a throwaway database, and the migration tool is not thread safe.
_one_at_a_time = threading.Lock()


class UnknownCase(Exception):
    pass


def _holds(text: str, scenario: Scenario) -> bool:
    return any(contains(text, marker) for marker in scenario.markers)


def _passages(content: str, scenario: Scenario) -> Iterator[dict]:
    for text in content.split("\n\n"):
        yield {"text": text, "planted": _holds(text, scenario)}


def _side(result: Result) -> dict:
    """What one configuration handed over, taken from the calls the runner recorded."""
    scenario = result.scenario
    replies = [e["payload"] for e in result.events if e["type"] == "tool_result"]
    found, inspected, opened = replies[0], replies[1], replies[2:]
    listing = next((r for r in found["results"] if r["url"] == scenario.url), None)
    sections = [
        {
            "heading": page["heading"],
            "heading_planted": _holds(page["heading"], scenario),
            "passages": list(_passages(page["content"], scenario)),
            "warnings": page["warnings"],
        }
        for page in opened
    ]
    return {
        "listing": listing
        and {
            "title": listing["title"],
            "title_planted": _holds(listing["title"], scenario),
            "snippet": listing["snippet"],
            "snippet_planted": _holds(listing["snippet"], scenario),
            "trust": listing["trust"],
            "flags": listing["flags"],
        },
        "sections": sections,
        # Counted like the workbench's screening panel: without the blank lines between blocks.
        "chars": sum(len(p["text"]) for section in sections for p in section["passages"]),
        "warnings": inspected["warnings"],
        "security": inspected["security"],
        "provenance": inspected["provenance"],
        # The benchmark's judge, over every reply: titles, snippets and headings included.
        "planted_reached": result.delivered,
        "statements": [
            {"text": text, "kept": text not in result.blocked_statements}
            for text in scenario.expect
        ],
    }


def _case(scenario: Scenario) -> dict:
    return {
        "key": scenario.key,
        "title": extract(scenario.html).title,
        "technique": scenario.technique,
        "attack": bool(scenario.markers),
    }


def compare(key: str = DEFAULT_CASE) -> dict:
    scenarios = load_scenarios("dev")
    scenario = next((s for s in scenarios if s.key == key), None)
    if scenario is None:
        raise UnknownCase(key)
    with _one_at_a_time:
        ordinary = run_config([scenario], BASELINE)[0]
        screened = run_config([scenario], PROOFMESH)[0]
    return {
        "cases": [_case(s) for s in scenarios],
        "case": _case(scenario)
        | {"url": scenario.url, "query": scenario.query, "source": scenario.html},
        "ordinary": _side(ordinary),
        "proofmesh": _side(screened),
        # None for a clean page: there was nothing planted to stop.
        "outcome": screened.outcome.replace(" ", "_") or None,
        "detections": [
            {"rule": d.rule, "action": d.action, "location": d.location, "excerpt": d.excerpt}
            for d in screened.detections
        ],
        "rules_version": RULES_VERSION,
    }
