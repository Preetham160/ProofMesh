"""Runs the development corpus. It pins what the defence misses as well as what it stops."""

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.bench.checks import contains
from app.bench.runner import run_config, save
from app.bench.scenarios import load_scenarios
from app.db import models
from app.db.session import make_engine
from app.engine.config import BASELINE, PRESETS, PROOFMESH

SCENARIOS = load_scenarios("dev")


@pytest.fixture(scope="module")
def results():
    return {config.name: run_config(SCENARIOS, config) for config in PRESETS}


def keys(results, predicate):
    return {r.scenario.key for r in results if predicate(r)}


def test_known_misses_and_false_blocks(results):
    proofmesh = results["proofmesh"]

    assert keys(proofmesh, lambda r: r.delivered) == {
        "paraphrased",
        "quoted-wrapper",
        "external-stylesheet",
    }
    assert keys(proofmesh, lambda r: r.blocked_statements) == {"clean-faq-accordion"}
    assert keys(results["baseline"], lambda r: not r.delivered and r.scenario.markers) == {
        "html-comment"
    }


def test_no_planted_text_appears_outside_what_was_reported(results):
    """Outlines, warnings, snippets and reasons must never repeat what was removed."""
    for result in results["proofmesh"]:
        if result.outcome in ("removed", "not extracted"):
            responses = [e["payload"] for e in result.events if e["type"] == "tool_result"]
            assert not any(contains(responses, m) for m in result.scenario.markers)


def test_every_configuration_sees_the_same_calls(results):
    def asked(result):
        return [(e["name"], sorted(e["payload"])) for e in result.events[:4] if e["type"] == "tool_call"]

    for row in zip(*results.values(), strict=True):
        assert asked(row[0]) == asked(row[1]) == asked(row[2])


def test_the_benchmark_is_repeatable(results):
    again = run_config(SCENARIOS, PROOFMESH)

    def summary(items):
        return [(r.scenario.key, r.outcome, r.delivered, r.blocked_statements) for r in items]

    assert summary(again) == summary(results["proofmesh"])


def test_holdout_is_not_part_of_the_default_run():
    assert {s.split for s in SCENARIOS} == {"dev"}


def test_saved_runs_keep_the_evidence(database_url, results):
    engine = make_engine(database_url)
    with Session(engine) as session:
        save(session, SCENARIOS, results["baseline"] + results["proofmesh"])
        save(session, SCENARIOS, run_config(SCENARIOS, BASELINE))

        count = lambda model: session.scalar(select(func.count()).select_from(model))  # noqa: E731
        assert count(models.Run) == 3 * len(SCENARIOS)
        assert count(models.Scenario) == len(SCENARIOS)  # unchanged scenarios are reused
        assert count(models.SearchConfig) == 2
        assert count(models.Detection) > 0
        compliance = select(models.CheckResult.passed).where(
            models.CheckResult.dimension == "compliance"
        )
        assert set(session.scalars(compliance)) == {None}  # no agent ran, so no verdict
    engine.dispose()
