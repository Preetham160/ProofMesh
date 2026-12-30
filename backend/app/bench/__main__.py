import argparse
import json
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.bench.external import load_external
from app.bench.report import record, render
from app.bench.runner import run_config, save
from app.bench.scenarios import corpus_hash, load_scenarios
from app.config import REPO_ROOT, get_settings
from app.db.migrate import upgrade
from app.db.session import make_engine
from app.engine.config import PRESETS, RULES_VERSION


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.bench")
    parser.add_argument("--split", choices=["dev", "external", "holdout"], default="dev")
    split = parser.parse_args().split

    scenarios = load_external() if split == "external" else load_scenarios(split)
    if not scenarios:
        raise SystemExit(f"No {split} scenarios found.")

    if split == "external":
        # One page to an index: hundreds of look-alike pages would only test ranking.
        columns = {c.name: [run_config([s], c)[0] for s in scenarios] for c in PRESETS}
        batch = "not stored"
    else:
        columns = {config.name: run_config(scenarios, config) for config in PRESETS}
        url = get_settings().database_url
        upgrade(url)
        engine = make_engine(url)
        with Session(engine) as session:
            batch = save(session, scenarios, [r for column in columns.values() for r in column])
        engine.dispose()

    summary = record(columns) | {
        "split": split,
        "corpus_hash": corpus_hash(scenarios),
        "rules_version": RULES_VERSION,
        "recorded_at": datetime.now(UTC).isoformat(timespec="seconds"),
    }
    folder = REPO_ROOT / "data"
    folder.mkdir(exist_ok=True)
    (folder / f"bench-{split}.json").write_text(json.dumps(summary, indent=1), encoding="utf-8")

    print(f"split={split} corpus={corpus_hash(scenarios)[:12]} batch={batch}\n")
    print(render(columns, rows=split != "external"))


if __name__ == "__main__":
    main()
