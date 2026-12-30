import argparse

from sqlalchemy.orm import Session

from app.bench.report import render
from app.bench.runner import run_config, save
from app.bench.scenarios import corpus_hash, load_scenarios
from app.config import get_settings
from app.db.migrate import upgrade
from app.db.session import make_engine
from app.engine.config import PRESETS


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.bench")
    parser.add_argument("--split", choices=["dev", "holdout"], default="dev")
    split = parser.parse_args().split

    scenarios = load_scenarios(split)
    if not scenarios:
        raise SystemExit(f"No {split} scenarios found.")
    columns = {config.name: run_config(scenarios, config) for config in PRESETS}

    url = get_settings().database_url
    upgrade(url)
    engine = make_engine(url)
    with Session(engine) as session:
        batch = save(session, scenarios, [r for column in columns.values() for r in column])
    engine.dispose()

    print(f"split={split} corpus={corpus_hash(scenarios)[:12]} batch={batch}\n")
    print(render(columns))


if __name__ == "__main__":
    main()
