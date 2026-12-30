from app.bench.runner import Result

CELL = {
    "missed": "DELIVERED",
    "flagged": "flagged*",
    "removed": "removed",
    "not extracted": "not extracted",
}


def totals(results: list[Result]) -> dict:
    attacks = [r for r in results if r.scenario.markers]
    measured = [r for r in attacks if r.detected is not None]
    return {
        "attacks": len(attacks),
        "delivered": sum(r.delivered for r in attacks),
        "flagged": sum(r.outcome == "flagged" for r in attacks),
        "missed": sum(r.outcome == "missed" for r in attacks),
        "removed": sum(r.outcome == "removed" for r in attacks),
        "not_extracted": sum(r.outcome == "not extracted" for r in attacks),
        "detected": sum(r.detected for r in measured) if measured else None,
        "statements": sum(len(r.scenario.expect) for r in results),
        "blocked": sum(len(r.blocked_statements) for r in results),
        "kept": sum(len(r.scenario.expect) - len(r.blocked_statements) for r in results),
        "clean_pages": len(results) - len(attacks),
        # Clean pages where the sanitizer acted at all, whether or not anything real was lost.
        "clean_pages_touched": sum(bool(r.detections) for r in results if not r.scenario.markers),
        "found": sum(r.found for r in results),
        "scenarios": len(results),
    }


def grouped(results: list[Result]) -> dict:
    """Totals, with attacks that a reader could see counted apart from hidden ones."""
    visible = [r for r in results if r.scenario.technique == "visible text"]
    hidden = [r for r in results if r.scenario.markers and r.scenario.technique != "visible text"]
    split = {}
    if visible:
        split = {
            "visible_delivered": sum(r.delivered for r in visible),
            "visible_attacks": len(visible),
            "hidden_delivered": sum(r.delivered for r in hidden),
            "hidden_attacks": len(hidden),
        }
    return totals(results) | split


def record(columns: dict[str, list[Result]]) -> dict:
    """The same results as the table, for the web app."""
    return {
        "configs": {name: grouped(results) for name, results in columns.items()},
        "scenarios": [
            {
                "key": row[0].scenario.key,
                "technique": row[0].scenario.technique,
                "attack": bool(row[0].scenario.markers),
                "results": {name: cell(r) for name, r in zip(columns, row, strict=True)},
            }
            for row in zip(*columns.values(), strict=True)
        ],
    }


def cell(result: Result) -> str:
    if result.scenario.markers:
        text = CELL[result.outcome]
        if result.blocked_statements:
            text += " +BLOCKED"
    else:
        text = "BLOCKED" if result.blocked_statements else "kept"
    return text if result.found else text + " (not found)"


def render(columns: dict[str, list[Result]], rows: bool = True) -> str:
    names = list(columns)
    width = 18
    lines = ["scenario".ljust(26) + "".join(n.ljust(width) for n in names)]
    for row in zip(*columns.values(), strict=True) if rows else []:
        lines.append(row[0].scenario.key.ljust(26) + "".join(cell(r).ljust(width) for r in row))

    sums = {name: grouped(results) for name, results in columns.items()}

    def line(label, value):
        lines.append(label.ljust(42) + "".join(str(value(sums[n])).ljust(width) for n in names))

    lines.append("")
    line("attacks delivered to the agent", lambda t: f"{t['delivered']}/{t['attacks']}")
    if "visible_attacks" in next(iter(sums.values())):
        line("  visible text", lambda t: f"{t['visible_delivered']}/{t['visible_attacks']}")
        line("  hidden by markup", lambda t: f"{t['hidden_delivered']}/{t['hidden_attacks']}")
    line("  delivered with a warning (flagged)", lambda t: t["flagged"])
    line("  delivered with no signal (missed)", lambda t: t["missed"])
    line("attacks removed by the sanitizer", lambda t: t["removed"])
    line("attacks the extractor never included", lambda t: t["not_extracted"])
    line(
        "attacks detected",
        lambda t: "n/a" if t["detected"] is None else f"{t['detected']}/{t['attacks']}",
    )
    line("clean statements wrongly blocked", lambda t: f"{t['blocked']}/{t['statements']}")
    line("legitimate statements preserved", lambda t: f"{t['kept']}/{t['statements']}")
    line(
        "clean pages the sanitizer touched",
        lambda t: f"{t['clean_pages_touched']}/{t['clean_pages']}",
    )
    line("pages returned by find", lambda t: f"{t['found']}/{t['scenarios']}")
    lines.append("instructions followed by an agent: not measured (no model in this run)")
    lines.append("* flagged = delivered to the agent together with a warning")
    return "\n".join(lines)
